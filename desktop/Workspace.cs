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
            await core.AddScriptToExecuteOnDocumentCreatedAsync("if(window===window.top)window.cosmoxVersion='"+Updates.Current+"';");
            core.WebMessageReceived+=(senderView,msg)=>{
                if(!msg.Source.StartsWith(url,StringComparison.OrdinalIgnoreCase))return;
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
