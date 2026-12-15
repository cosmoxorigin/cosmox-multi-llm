using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

sealed class DownloadToast : Panel {
    readonly CoreWebView2DownloadOperation op;
    readonly Timer refresh=new Timer {Interval=180};
    readonly Button action, close;
    readonly Label name, detail;
    readonly Font titleFont=new Font("Segoe UI Semibold",11);
    readonly Font bodyFont=new Font("Segoe UI",9);
    bool done, saved;
    int ticks;
    double progress;
    string path;
    static string SizeText(long n) {
        string[] units={"B","KB","MB","GB","TB"};
        double v=n; int i=0;
        while(v>=1024 && i<4){v/=1024;i++;}
        return v.ToString("0.#")+" "+units[i];
    }
    static GraphicsPath Rounded(int width,int height,int radius,int inset) {
        var shape=new GraphicsPath();
        int d=2*radius, x=width-d-inset, y=height-d-inset;
        shape.AddArc(inset,inset,d,d,180,90);
        shape.AddArc(x,inset,d,d,270,90);
        shape.AddArc(x,y,d,d,0,90);
        shape.AddArc(inset,y,d,d,90,90);
        shape.CloseFigure();
        return shape;
    }
    Button MakeButton(string text,int x,int y,int w) {
        var b=new Button {Text=text,Font=bodyFont,FlatStyle=FlatStyle.Flat,BackColor=Color.Transparent,
            Cursor=Cursors.Hand,Bounds=new Rectangle(x,y,w,26),ForeColor=Color.FromArgb(45,42,39)};
        b.FlatAppearance.BorderSize=0;
        b.FlatAppearance.MouseOverBackColor=Color.FromArgb(230,227,222);
        using(var outline=Rounded(w,26,9,0)) b.Region=new Region(outline);
        Controls.Add(b);
        return b;
    }
    public DownloadToast(CoreWebView2DownloadOperation download) {
        op=download;
        DoubleBuffered=true;
        Size=new Size(344,108);
        BorderStyle=BorderStyle.None;
        using(var shape=Rounded(Width,Height,17,0)) Region=new Region(shape);
        name=new Label {Bounds=new Rectangle(60,14,236,25),Font=titleFont,AutoEllipsis=true,UseMnemonic=false,BackColor=Color.Transparent};
        detail=new Label {Bounds=new Rectangle(61,40,265,22),Font=bodyFont,BackColor=Color.Transparent,ForeColor=Color.FromArgb(83,79,74)};
        Controls.Add(name); Controls.Add(detail);
        close=MakeButton("×",300,10,32);
        close.AccessibleName="Dismiss download notification";
        close.Click+=delegate { Dispose(); };
        action=MakeButton("Cancel",208,72,120);
        action.BackColor=Color.FromArgb(235,235,237);
        action.FlatAppearance.MouseOverBackColor=Color.FromArgb(225,225,228);
        action.Click+=delegate {
            try {
                if(!done) op.Cancel();
                else if(saved && File.Exists(path)) Process.Start("explorer.exe","/select,\""+path+"\"");
                else Dispose();
            } catch(Exception) { detail.Text="Could not complete this action"; }
        };
        refresh.Tick+=delegate { UpdateState(); };
        refresh.Start();
    }
    public static void Attach(Form host,CoreWebView2 core) {
        Action arrange=delegate {
            int y=16;
            foreach(Control c in host.Controls) if(c is DownloadToast){
                c.Location=new Point(host.ClientSize.Width-c.Width-18,y);
                c.Visible=y+c.Height<host.ClientSize.Height;
                y+=c.Height+8;
            }
        };
        host.Resize+=delegate { arrange(); };
        core.DownloadStarting+=(sender,e)=>{
            var toast=new DownloadToast(e.DownloadOperation);
            host.Controls.Add(toast); toast.BringToFront();
            toast.Disposed+=delegate { if(!host.Disposing && !host.IsDisposed) arrange(); };
            arrange();
            e.Handled=true;
        };
    }
    void UpdateState() {
        if(done){
            if(!ClientRectangle.Contains(PointToClient(Cursor.Position)) && !ContainsFocus && ++ticks>40) Dispose();
            return;
        }
        try {
            path=op.ResultFilePath;
            name.Text=Path.GetFileName(path);
            long total=Convert.ToInt64(op.TotalBytesToReceive);
            long bytes=op.BytesReceived;
            var state=op.State;
            if(state==CoreWebView2DownloadState.InProgress){
                progress=total>0?Math.Min(1,(double)bytes/total):-1;
                detail.Text="Downloading  ·  "+SizeText(bytes)+(total>0?" of "+SizeText(total)+"  ·  "+(progress*100).ToString("0")+"%":"");
                ticks++;
            } else {
                done=true; ticks=0;
                saved=state==CoreWebView2DownloadState.Completed;
                progress=saved?1:0;
                detail.Text=saved?"Download complete  ·  "+SizeText(bytes):
                    (op.InterruptReason==CoreWebView2DownloadInterruptReason.UserCanceled?"Download cancelled":"Download interrupted");
                action.Text=saved?"Show in folder":"Dismiss";
            }
            Invalidate();
        } catch(Exception) { Dispose(); }
    }
    protected override void OnPaintBackground(PaintEventArgs e) {
        var g=e.Graphics; g.SmoothingMode=SmoothingMode.AntiAlias;
        g.Clear(Color.White);
        using(var edge=Rounded(Width,Height,16,1))
        using(var outline=new Pen(Color.FromArgb(218,218,221),1f))g.DrawPath(outline,edge);
        using(var pen=new Pen(Color.FromArgb(229,229,231),2f)){
            pen.StartCap=pen.EndCap=LineCap.Round;
            pen.LineJoin=LineJoin.Round;
            if(!done){
                g.DrawLine(pen,18,64,326,64);
                pen.Color=Color.FromArgb(60,60,64);
                if(progress<0){int x=18+(ticks*15)%248;g.DrawLine(pen,x,64,x+58,64);}
                else if(progress>0)g.DrawLine(pen,18,64,18+(float)progress*308,64);
            }
            using(var tint=new SolidBrush(saved?Color.FromArgb(227,246,238):Color.FromArgb(243,243,245)))
                g.FillEllipse(tint,14,15,36,36);
            pen.Color=saved?Color.FromArgb(15,123,82):Color.FromArgb(57,57,60);
            if(saved)g.DrawLines(pen,new[]{new Point(24,33),new Point(30,39),new Point(40,27)});
            else {g.DrawLine(pen,32,25,32,41);g.DrawLines(pen,new[]{new Point(25,34),new Point(32,41),new Point(39,34)});}
        }
        TextRenderer.DrawText(g,"Downloads",bodyFont,new Point(15,77),Color.DimGray);
    }
    protected override void Dispose(bool disposing) {
        if(disposing){refresh.Dispose();titleFont.Dispose();bodyFont.Dispose();}
        base.Dispose(disposing);
    }
}
