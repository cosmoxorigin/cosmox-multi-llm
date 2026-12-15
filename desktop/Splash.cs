using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

sealed class Splash : Form {
    static Splash current;
    readonly Bitmap glass=new Bitmap(typeof(Splash).Assembly.GetManifestResourceStream("Splash.bmp"));
    protected override void Dispose(bool disposing) {
        if(disposing){timer.Dispose(); glass.Dispose();}
        base.Dispose(disposing);
    }
    readonly Timer timer = new Timer {Interval=32};
    readonly System.Diagnostics.Stopwatch clock=System.Diagnostics.Stopwatch.StartNew();
    string message;
    public static void Begin(string text) {
        if(current==null) { current=new Splash(); current.Show(); }
        current.message=text;
        current.Refresh();
    }
    public static void End() {
        if(current==null) return;
        current.timer.Dispose();
        current.Dispose();
        current=null;
    }
    public Splash() {
        Text="Cosmox Multi LLM";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen;
        FormBorderStyle=FormBorderStyle.None;
        DoubleBuffered=true;
        ClientSize=new Size(472,300);
        BackColor=Color.FromArgb(244,242,239);
        timer.Tick+=delegate{Invalidate();};
        timer.Start();
    }
    protected override void OnPaint(PaintEventArgs e) {
        var g=e.Graphics;
        g.SmoothingMode=SmoothingMode.AntiAlias;
        g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
        g.DrawImage(glass,ClientRectangle);
        var t=clock.ElapsedMilliseconds/1000f;
        var shine=236+50*(float)Math.Cos(t*1.6);
        var top=85+50*(float)Math.Sin(t*1.6);
        for(int i=10;i>0;i--)
            using(var light=new SolidBrush(Color.FromArgb(i<3?180:21,255,255,255)))
                g.FillEllipse(light,(float)shine-i,(float)top-i,2*i,2*i);
        using(var f=new Font("Segoe UI Semibold",26,GraphicsUnit.Pixel))
        using(var small=new Font("Segoe UI",14,GraphicsUnit.Pixel))
        using(var muted=new SolidBrush(Color.FromArgb(78,74,70)))
        using(var center=new StringFormat{Alignment=StringAlignment.Center}) {
            g.DrawString(Text,f,Brushes.Black,236,150,center);
            g.DrawString(message??"Starting local gateway",small,muted,236,199,center);
        }
        using(var p=new Pen(Color.FromArgb(211,207,201),3))
            g.DrawLine(p,116,247,356,247);
        float start=116+90*(1-(float)Math.Cos(t*3));
        using(var p=new Pen(Color.FromArgb(50,48,45),3))
            g.DrawLine(p,start,247,start+60,247);
    }
}
