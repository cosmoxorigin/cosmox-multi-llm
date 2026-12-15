using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

sealed class UpdateToast : Panel {
    readonly Timer timer=new Timer { Interval=6500 };
    readonly string heading, detail;
    readonly Font titleFont=new Font("Segoe UI Semibold",11);
    readonly Font bodyFont=new Font("Segoe UI",9.5f);
    readonly Button dismiss;
    public UpdateToast(string title,string message) {
        heading=title; detail=message;
        DoubleBuffered=true;
        Width=360;
        Height=Math.Max(94,TextRenderer.MeasureText(detail,bodyFont,new Size(258,0),
            TextFormatFlags.WordBreak|TextFormatFlags.NoPadding|TextFormatFlags.NoPrefix).Height+62);
        using(var outline=Shape(0)) Region=new Region(outline);
        AccessibleName=title+". "+message;
        AccessibleRole=AccessibleRole.Alert;
        dismiss=new Button{Text="\u00d7",FlatStyle=FlatStyle.Flat,BackColor=Color.Transparent,
            Bounds=new Rectangle(320,10,30,30),Cursor=Cursors.Hand,AccessibleName="Dismiss update notification"};
        dismiss.FlatAppearance.BorderSize=0;
        dismiss.FlatAppearance.MouseOverBackColor=Color.FromArgb(233,230,225);
        dismiss.Click+=delegate { Dispose(); };
        Controls.Add(dismiss);
        timer.Tick+=delegate { if(!ContainsFocus && !ClientRectangle.Contains(PointToClient(Cursor.Position))) Dispose(); };
        timer.Start();
    }
    GraphicsPath Shape(int inset) {
        var path=new GraphicsPath();
        int x=Width-36-inset,y=Height-36-inset;
        path.AddArc(inset,inset,36,36,180,90);
        path.AddArc(x,inset,36,36,270,90);
        path.AddArc(x,y,36,36,0,90);
        path.AddArc(inset,y,36,36,90,90);
        path.CloseFigure();
        return path;
    }
    protected override void OnPaintBackground(PaintEventArgs e) {
        var g=e.Graphics;
        g.SmoothingMode=SmoothingMode.AntiAlias;
        using(var glass=new LinearGradientBrush(ClientRectangle,Color.White,Color.FromArgb(242,236,229),28f))
            g.FillRectangle(glass,ClientRectangle);
        using(var edge=Shape(1))
        using(var pen=new Pen(Color.FromArgb(211,206,198))) g.DrawPath(pen,edge);
        g.FillEllipse(Brushes.White,15,18,40,40);
        using(var pen=new Pen(Color.FromArgb(57,52,47),1.3f)){
            var state=g.Save();
            g.TranslateTransform(35,38);
            for(int i=0;i<8;i++){g.DrawEllipse(pen,-15,-7,30,14);g.RotateTransform(22.5f);}
            g.Restore(state);
        }
        TextRenderer.DrawText(g,heading,titleFont,new Rectangle(66,15,252,25),Color.FromArgb(35,32,30),
            TextFormatFlags.NoPadding|TextFormatFlags.NoPrefix|TextFormatFlags.EndEllipsis);
        TextRenderer.DrawText(g,detail,bodyFont,new Rectangle(66,43,258,Height-51),Color.FromArgb(86,81,75),
            TextFormatFlags.WordBreak|TextFormatFlags.NoPadding|TextFormatFlags.NoPrefix);
    }
    protected override void Dispose(bool disposing) {
        if(disposing){timer.Dispose();titleFont.Dispose();bodyFont.Dispose();}
        base.Dispose(disposing);
    }
}
