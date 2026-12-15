using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

sealed class Workspace : Form {
    readonly WebView2 view = new WebView2 { Dock=DockStyle.Fill };
    readonly Label status = new Label { Dock=DockStyle.Fill, TextAlign=ContentAlignment.MiddleCenter,
        BackColor=Color.FromArgb(18,26,64), ForeColor=Color.White, Font=new Font("Segoe UI",16),
        Text="Cosmox Multi LLM\n\nOpening your local workspace..." };
    string url;
    System.Threading.Tasks.Task warmup;
    public void Prepare() {
        warmup=InitializeView();
    }
    async System.Threading.Tasks.Task InitializeView() {
        var env=await CoreWebView2Environment.CreateAsync(null,Path.GetFullPath("server/data/DesktopProfile"));
        if(!IsDisposed)await view.EnsureCoreWebView2Async(env);
    }
    public void SetGateway(string address){ url=address; }
    readonly bool test;
    public static int Result=1;
    public Workspace(string address,bool smoke) {
        Opacity=0; FormClosed+=delegate { Splash.End(); }; url=address; test=smoke;
        Text="Cosmox Multi LLM";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        MinimumSize=new Size(720,480);
        var screen=Screen.PrimaryScreen.WorkingArea;
        Size=new Size(Math.Min(screen.Width-40,1440),Math.Min(screen.Height-40,960));
        StartPosition=FormStartPosition.CenterScreen;
        Controls.Add(status);
        Controls.Add(view);
        status.BringToFront();
        Shown += LoadWorkspace;
    }
    void External(string value) {
        Uri dest;
        if(Uri.TryCreate(value,UriKind.Absolute,out dest) && (dest.Scheme=="https" || dest.Scheme=="http"))
            try { Process.Start(dest.AbsoluteUri); } catch(Exception) {}
    }
    bool confirmingTests;
    bool ConfirmTests(int count, int unknown) {
        using(var dialog=new Form {
            Text="Cosmox Multi LLM",Icon=Icon,StartPosition=FormStartPosition.CenterParent,
            AutoScaleMode=AutoScaleMode.Dpi,FormBorderStyle=FormBorderStyle.FixedDialog,
            MinimizeBox=false,MaximizeBox=false,ShowInTaskbar=false,BackColor=Color.White,
            Font=new Font("Segoe UI",10),ClientSize=new Size(440,222)
        }){
            var title=new Label {Text="Test "+count+(count==1?" model?":" models?"),Font=new Font("Segoe UI Semibold",16),
                ForeColor=Color.FromArgb(30,30,32),Bounds=new Rectangle(22,20,395,38)};
            var description=new Label {Text="Each model receives one short prompt. Free pricing is unconfirmed for "+unknown+
                (unknown==1?" model.":" models.")+" Your provider may charge credits for these tests.",
                ForeColor=Color.FromArgb(68,68,72),Bounds=new Rectangle(24,68,392,79)};
            var footer=new Panel {Dock=DockStyle.Bottom,Height=68,BackColor=Color.FromArgb(247,247,248)};
            var cancel=new Button {Text="Cancel",Bounds=new Rectangle(179,15,106,37),DialogResult=DialogResult.Cancel,FlatStyle=FlatStyle.System,TabIndex=0};
            var run=new Button {Text=count==1?"Run test":"Run tests",Bounds=new Rectangle(295,15,122,37),DialogResult=DialogResult.OK,FlatStyle=FlatStyle.System,TabIndex=1};
            footer.Controls.AddRange(new Control[]{cancel,run});
            dialog.Controls.AddRange(new Control[]{title,description,footer});
            dialog.CancelButton=cancel;
            dialog.AcceptButton=cancel;
            dialog.Shown+=delegate{cancel.Focus();};
            return dialog.ShowDialog(this)==DialogResult.OK;
        }
    }
    async void LoadWorkspace(object sender,EventArgs args) {
        try {
            await (warmup ?? InitializeView());
            if(IsDisposed) return;
            var core=view.CoreWebView2;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.IsWebMessageEnabled=true;
            Action notify=delegate {
                if(!IsDisposed && !view.IsDisposed)
                    core.PostWebMessageAsString(Updates.Available?"update-available":"update-current");
            };
            Updates.AvailabilityChanged+=notify;
            FormClosed+=delegate { Updates.AvailabilityChanged-=notify; };
            await core.AddScriptToExecuteOnDocumentCreatedAsync("if(window===window.top)window.cosmoxTestDialog=true;if(window===window.top)window.cosmoxVersion='"+Updates.Current+"';");
            core.WebMessageReceived+=(senderView,msg)=>{
                if(!msg.Source.StartsWith(url,StringComparison.OrdinalIgnoreCase))return;
                var request=System.Text.RegularExpressions.Regex.Match(msg.WebMessageAsJson,"^\"confirm-tests:([a-f0-9-]{36}):([0-9]{1,6}):([0-9]{1,6})\"$");
                if(request.Success){
                    int count=int.Parse(request.Groups[2].Value), unknown=int.Parse(request.Groups[3].Value);
                    string reply="tests-result:"+request.Groups[1].Value+":";
                    if(confirmingTests || unknown<1 || count<unknown){core.PostWebMessageAsString(reply+"cancel");return;}
                    confirmingTests=true;
                    BeginInvoke(new Action(delegate{
                        try {
                            if(IsDisposed || view.IsDisposed)return;
                            bool accepted=ConfirmTests(count,unknown);
                            if(!IsDisposed && !view.IsDisposed)core.PostWebMessageAsString(reply+(accepted?"run":"cancel"));
                        } finally {confirmingTests=false;}
                    }));
                    return;
                }
                if(msg.WebMessageAsJson=="\"update-status\""){notify();return;}
                if(msg.WebMessageAsJson!="\"check-updates\"")return;
                BeginInvoke(new Action(async delegate {
                    await Updates.RunCheck(true);
                    if(!IsDisposed && !view.IsDisposed) core.PostWebMessageAsString("update-finished");
                }));
            };
            core.Settings.AreHostObjectsAllowed=false;
            core.Settings.AreDevToolsEnabled=false;
            core.NewWindowRequested+=(s,e)=>{ e.Handled=true; External(e.Uri); };
            core.NavigationStarting+=(s,e)=>{
                if(!e.Uri.StartsWith(url,StringComparison.OrdinalIgnoreCase)){
                    e.Cancel=true;
                    if(e.IsUserInitiated) External(e.Uri);
                }
            };
            DownloadToast.Attach(this,core); core.Navigate(url);
            for(int i=0;i<166;i++){
                await System.Threading.Tasks.Task.Delay(i<20?50:200);
                if(IsDisposed) return;
                var ready=await core.ExecuteScriptAsync("document.querySelector('#root')?.innerText.includes('New chat') || (document.querySelector('#root')?.innerText.length > 100 && !!document.querySelector('button'))");
                if(ready=="true"){
                    status.Hide(); Opacity=1; Splash.End(); Activate();
                    view.Focus();
                    Result=0;
                    if(test) Application.Exit();
                    return;
                }
            }
            throw new Exception("The workspace took too long to load.");
        } catch(Exception e) {
            if(IsDisposed) return;
            Opacity=1; Splash.End(); Activate();
            status.Text="Cosmox Multi LLM\n\n"+e.Message+"\n\nClose this window and reopen from the tray.";
            if(e is WebView2RuntimeNotFoundException) {
                status.Text="Microsoft Edge WebView2 Runtime is required.\nClick here to download it from Microsoft.";
                status.Cursor=Cursors.Hand;
                status.Click+=delegate { External("https://developer.microsoft.com/microsoft-edge/webview2/"); };
            }
            if(test) { File.WriteAllText("ui-check.log",e.ToString()); Application.Exit(); }
        }
    }
}
