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
    Button MakeButton(string text,int x,int y,int w) {
        var b=new Button {Text=text,Font=bodyFont,FlatStyle=FlatStyle.Flat,BackColor=Color.Transparent,
            Cursor=Cursors.Hand,Bounds=new Rectangle(x,y,w,26),ForeColor=Color.FromArgb(45,42,39)};
        b.FlatAppearance.BorderSize=0;
        b.FlatAppearance.MouseOverBackColor=Color.FromArgb(230,227,222);
        Controls.Add(b);
        return b;
    }
    public DownloadToast(CoreWebView2DownloadOperation download) {
        op=download;
        DoubleBuffered=true;
        Size=new Size(344,108);
        using(var shape=new GraphicsPath()){
            shape.AddArc(0,0,36,36,180,90); shape.AddArc(308,0,36,36,270,90);
            shape.AddArc(308,72,36,36,0,90); shape.AddArc(0,72,36,36,90,90);
            shape.CloseFigure(); Region=new Region(shape);
        }
        name=new Label {Bounds=new Rectangle(60,14,236,25),Font=titleFont,AutoEllipsis=true,UseMnemonic=false,BackColor=Color.Transparent};
        detail=new Label {Bounds=new Rectangle(61,40,265,22),Font=bodyFont,BackColor=Color.Transparent,ForeColor=Color.FromArgb(83,79,74)};
        Controls.Add(name); Controls.Add(detail);
        close=MakeButton("×",300,10,32);
        close.AccessibleName="Dismiss download notification";
        close.Click+=delegate { Dispose(); };
        action=MakeButton("Cancel",212,74,120);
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
        using(var glass=new LinearGradientBrush(ClientRectangle,Color.White,Color.FromArgb(235,229,222),35f))
            g.FillRectangle(glass,ClientRectangle);
        using(var pen=new Pen(Color.FromArgb(212,206,199),2)){
            g.DrawLine(pen,20,66,324,66);
            pen.Color=Color.FromArgb(46,44,40);
            if(progress<0){ int x=20+(ticks*15)%245; g.DrawLine(pen,x,66,x+58,66); }
            else if(progress>0) g.DrawLine(pen,20,66,20+(float)progress*304,66);
            g.FillEllipse(Brushes.White,15,16,36,36);
            g.DrawEllipse(pen,15,16,36,36);
            if(saved) g.DrawLines(pen,new[]{new Point(25,34),new Point(31,40),new Point(41,28)});
            else {g.DrawLine(pen,33,25,33,41);g.DrawLines(pen,new[]{new Point(26,34),new Point(33,41),new Point(40,34)});}
        }
        g.DrawString("Downloads",bodyFont,Brushes.DimGray,18,80);
    }
    protected override void Dispose(bool disposing) {
        if(disposing){refresh.Dispose();titleFont.Dispose();bodyFont.Dispose();}
        base.Dispose(disposing);
    }
}
