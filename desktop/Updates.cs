using System;
using System.IO;
using System.Net;
using System.Text;
using System.Drawing;
using System.Diagnostics;
using System.Windows.Forms;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Text.RegularExpressions;
using System.Reflection;
using System.Threading.Tasks;
using Microsoft.Win32;

static class Updates {
    const string Repo="cosmoxorigin/cosmox-multi-llm";
    const string Prefs=@"HKEY_CURRENT_USER\Software\Cosmox\Desktop";
    static bool busy;
    public static bool Available { get; private set; }
    public static event Action AvailabilityChanged;
    static Timer clock;
    public static string Current { get { return Assembly.GetExecutingAssembly().GetName().Version.ToString(3); } }
    public class Release {
        public string tag_name {get;set;}
        public string body {get;set;}
        public bool draft {get;set;}
        public bool prerelease {get;set;}
        public Asset[] assets {get;set;}
    }
    public class Asset { public string name {get;set;} public long size {get;set;} }
    public static bool Newer(string tag) {
        Version target;
        return tag!=null && Regex.IsMatch(tag,@"^v[0-9]+\.[0-9]+\.[0-9]+\z") &&
            Version.TryParse(tag.Substring(1),out target) && target>new Version(Current);
    }
    public static bool Valid(string file) {
        using(var rsa=new RSACryptoServiceProvider(24))
        using(var reader=new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("Release.xml")))
        using(var sha=SHA256.Create())
        using(var input=File.OpenRead(file)){
            rsa.PersistKeyInCsp=false;
            rsa.FromXmlString(reader.ReadToEnd());
            string hash=BitConverter.ToString(sha.ComputeHash(input)).Replace("-","");
            return rsa.VerifyData(Encoding.UTF8.GetBytes(Path.GetFileName(file)+"|"+hash),"SHA256",File.ReadAllBytes(file+".sig"));
        }
    }
    static bool Enabled {get{return Convert.ToInt32(Registry.GetValue(Prefs,"Automatic",1)??1)!=0;}}
    public static void Attach(ContextMenuStrip menu){
        menu.Items.Add("Check for updates...   v"+Current,null,delegate { Check(true); });
        var option=new ToolStripMenuItem("Also check hourly while running"){Checked=Enabled,CheckOnClick=true};
        option.CheckedChanged+=delegate{Registry.SetValue(Prefs,"Automatic",option.Checked?1:0);};
        menu.Items.Add(option);
        bool startup=true;
        clock=new Timer{Interval=7000};
        clock.Tick+=delegate{
            clock.Interval=3600000;
            long last=Convert.ToInt64(Registry.GetValue(Prefs,"LastCheck",0L));
            if(startup || (Enabled && DateTime.UtcNow.Ticks-last>=TimeSpan.TicksPerHour)) Check(false);
            startup=false;
        };
        clock.Start();
    }
    public static NotifyIcon TrayIcon;
    static UpdateToast notice;
    static void Notice(string text,string title="Cosmox updates"){
        foreach(Form host in Application.OpenForms){
            if(!(host is Workspace) || !host.Visible || host.WindowState==FormWindowState.Minimized)continue;
            if(notice!=null && !notice.IsDisposed)notice.Dispose();
            notice=new UpdateToast(title,text);
            notice.Location=new Point(host.ClientSize.Width-notice.Width-20,host.ClientSize.Height-notice.Height-20);
            notice.Anchor=AnchorStyles.Right|AnchorStyles.Bottom;
            host.Controls.Add(notice);
            notice.BringToFront();
            return;
        }
        if(TrayIcon!=null && TrayIcon.Visible) TrayIcon.ShowBalloonTip(6000,title,text,ToolTipIcon.None);
    }
    public static string Installer(Release r){
        if(r.draft || r.prerelease || !Newer(r.tag_name)) return null;
        var name="Cosmox-Multi-LLM-Setup-"+r.tag_name.Substring(1)+"-x64.exe";
        var assets=r.assets??new Asset[0];
        var exe=Array.Find(assets,a=>a.name==name);
        var sig=Array.Find(assets,a=>a.name==name+".sig");
        if(exe==null || exe.size<=0 || exe.size>536870912 || sig==null || sig.size!=384)
            throw new InvalidDataException("No matching signed Windows installer.");
        return name;
    }
    static async void Check(bool manual){ await RunCheck(manual); }
    public static async Task RunCheck(bool manual){
        if(busy){if(manual)Notice("An update check is already running.");return;}
        busy=true;
        try {
            ServicePointManager.SecurityProtocol|=SecurityProtocolType.Tls12;
            using(var web=new WebClient()){
                web.Headers["User-Agent"]="Cosmox-Desktop/"+Current;
                web.Encoding=Encoding.UTF8;
                string json;
                try { json=await web.DownloadStringTaskAsync("https://api.github.com/repos/"+Repo+"/releases/latest"); }
                catch(WebException ex){
                    var response=ex.Response as HttpWebResponse;
                    if(response==null || response.StatusCode!=HttpStatusCode.NotFound) throw;
                    json="{}";
                }
                var release=new JavaScriptSerializer().Deserialize<Release>(json);
                string name=Installer(release);
                Available=name!=null;
                if(AvailabilityChanged!=null) AvailabilityChanged();
                Registry.SetValue(Prefs,"LastCheck",DateTime.UtcNow.Ticks,RegistryValueKind.QWord);
                if(name==null){
                    if(manual)Notice("Installed version "+Current+(release.tag_name==null?"\nNo public release found on GitHub.":"\nNo newer stable release found."),"No update available");
                    return;
                }
                Offer(web,release,name);
            }
        }catch(Exception ex){if(manual)Notice("Update unavailable. "+ex.Message);}
        finally{busy=false;}
    }
    static string Highlights(string body){
        var items=new System.Collections.Generic.List<string>();
        bool section=false;
        foreach(string raw in (body??"").Split('\n')){
            string line=raw.Trim();
            if(line.StartsWith("#")){
                if(section && items.Count>0)break;
                section=Regex.IsMatch(line,"highlights|what.s new|changes|improvements|fixes",RegexOptions.IgnoreCase);
                continue;
            }
            if(!Regex.IsMatch(line,@"^[-*+] ") || Regex.IsMatch(line,@"(?i)sha-?256|\.exe|\.sig|https?://"))continue;
            line=Regex.Replace(line.Substring(2),@"[*_#\x60]","").Trim();
            if(line.Length>0)items.Add("\u2022  "+line);
            if(items.Count==4)break;
        }
        return items.Count==0?"A newer stable version of Cosmox Multi LLM is available.":string.Join("\r\n\r\n",items);
    }
    static void Offer(WebClient web,Release release,string name){
        long size=Array.Find(release.assets,a=>a.name==name).size;
        using(var dialog=new Form{Text="Cosmox Multi LLM",ClientSize=new Size(500,410),BackColor=Color.FromArgb(249,248,246),
            FormBorderStyle=FormBorderStyle.FixedDialog,StartPosition=FormStartPosition.CenterScreen,MaximizeBox=false,MinimizeBox=false,
            Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath),Font=new Font("Segoe UI",10)}){
            var ink=Color.FromArgb(35,34,32);
            var muted=Color.FromArgb(91,87,83);
            var logo=new PictureBox{Bounds=new Rectangle(28,25,48,48),Image=dialog.Icon.ToBitmap(),SizeMode=PictureBoxSizeMode.Zoom};
            var title=new Label{Text="Update available",Bounds=new Rectangle(90,17,380,36),Font=new Font("Segoe UI Semibold",16),ForeColor=ink};
            var info=new Label{Text="v"+Current+"   \u2192   "+release.tag_name+"     \u00b7     "+(size/1048576d).ToString("0.0")+" MB",Bounds=new Rectangle(93,55,380,25),ForeColor=muted};
            var card=new Panel{Bounds=new Rectangle(26,98,448,149),BackColor=Color.White};
            var caption=new Label{Text="What's new",Font=new Font("Segoe UI Semibold",11),Bounds=new Rectangle(16,10,400,26)};
            var notes=new TextBox{Text=Highlights(release.body),ReadOnly=true,Multiline=true,ScrollBars=ScrollBars.Vertical,Bounds=new Rectangle(17,42,418,95),ForeColor=muted,BackColor=Color.White,BorderStyle=BorderStyle.None};
            card.Controls.AddRange(new Control[]{caption,notes});
            var state=new Label{Text="Preparing download...",Bounds=new Rectangle(26,262,448,43),ForeColor=muted};
            var track=new Panel{Bounds=new Rectangle(27,310,446,5),BackColor=Color.FromArgb(224,222,217)};
            var fill=new Panel{Bounds=new Rectangle(0,0,0,5),BackColor=ink};
            track.Controls.Add(fill);
            var exit=new Button{Text="Close",Bounds=new Rectangle(26,343,118,40),FlatStyle=FlatStyle.System,UseVisualStyleBackColor=true,TabIndex=2};
            var go=new Button{Text="Update && restart",FlatStyle=FlatStyle.System,UseVisualStyleBackColor=true,Bounds=new Rectangle(274,343,200,40),TabIndex=0,Enabled=false};
            notes.TabIndex=1;
            dialog.Controls.AddRange(new Control[]{logo,title,info,card,state,track,exit,go});
            dialog.ActiveControl=notes;
            string dir=Path.Combine(Path.GetTempPath(),"Cosmox-"+Guid.NewGuid().ToString("N"));
            string file=Path.Combine(dir,name);
            string baseUrl="https://github.com/"+Repo+"/releases/download/"+release.tag_name+"/"+name;
            bool pending=false,verified=false,cancel=false,installing=false,quit=false;
            int seconds=30;
            var countdown=new Timer{Interval=1000};
            dialog.FormClosed+=delegate{countdown.Dispose();};
            Action showCountdown=delegate{
                state.Text="Verified. Cosmox will restart in "+seconds+" seconds. Save your work.\r\nSetup will back up the database and reopen the app.";
            };
            countdown.Tick+=delegate{
                if(!verified || pending || installing || quit || dialog.IsDisposed)return;
                if(--seconds<=0){
                    countdown.Stop();
                    go.PerformClick();
                }else showCountdown();
            };
            exit.Click+=delegate{
                if(verified && countdown.Enabled){
                    countdown.Stop();
                    state.Text="Automatic restart paused. Select Update & restart when ready.";
                    exit.Text="Quit app";
                    return;
                }
                quit=verified;dialog.Close();
            };
            dialog.FormClosing+=(s,e)=>{
                if(e.CloseReason!=CloseReason.UserClosing)return;
                if(pending){quit=true;cancel=true;web.CancelAsync();e.Cancel=true;}
                else if(verified && !installing)quit=true;
            };
            int lastPercent=-1;
            web.DownloadProgressChanged+=(s,e)=>{
                if(dialog.IsDisposed || e.TotalBytesToReceive==384)return;
                int percent=(int)Math.Min(100,100d*e.BytesReceived/size);
                if(percent==lastPercent)return;
                lastPercent=percent;
                fill.Width=track.Width*percent/100;
                go.Text=percent+"%";
                state.Text="Downloading   "+(e.BytesReceived/1048576d).ToString("0.0")+" / "+(size/1048576d).ToString("0.0")+" MB";
            };
            Func<Task> download=async delegate {
                pending=true; cancel=false; lastPercent=-1; exit.Text="Quit app"; go.Enabled=false; dialog.AcceptButton=null;
                go.Text="Downloading..."; fill.Width=0; state.Text="Connecting to GitHub...";
                try{
                    Directory.CreateDirectory(dir);
                    await web.DownloadFileTaskAsync(baseUrl+".sig",file+".sig");
                    if(cancel)return;
                    await web.DownloadFileTaskAsync(baseUrl,file);
                    if(cancel)return;
                    state.Text="Checking the publisher signature..."; go.Text="Verifying...";
                    if(new FileInfo(file).Length!=size || !await Task.Run(()=>Valid(file)))throw new InvalidDataException();
                    if(cancel)return;
                    verified=true; fill.Width=track.Width;
                    title.Text="Update ready";
                    seconds=30;
                    showCountdown();
                    exit.Text="Pause restart"; go.Text="Restart now";
                    countdown.Start();
                }catch(Exception ex){
                    if(cancel)return;
                    title.Text="Update unavailable";
                    state.Text=ex is InvalidDataException?"The signature or file size did not match. Installation blocked.":"Download failed. Check your connection and try again.";
                    go.Text="Retry download"; exit.Text="Close"; fill.Width=0;
                }finally{
                    pending=false;
                    if(!dialog.IsDisposed){
                        go.Enabled=true;dialog.AcceptButton=go;go.Focus();
                        if(cancel)dialog.Close();
                    }
                }
            };
            dialog.Shown+=async delegate{await download();};
            go.Click+=async delegate{
                if(!verified){await download();return;}
                try{
                    countdown.Stop();
                    go.Enabled=false; exit.Enabled=false;
                    using(var locked=File.OpenRead(file)){
                        if(!await Task.Run(()=>Valid(file)))throw new InvalidDataException();
                        if(dialog.IsDisposed || quit)return;
                        string args="/SILENT /SP- /NORESTART /COSMOXUPDATE=1 /DIR=\""+Application.StartupPath+"\"";
                        Process.Start(new ProcessStartInfo(file,args){UseShellExecute=true});
                    }
                    installing=true;dialog.Close();
                }catch(Exception){
                    state.Text="Setup could not start. Download and verify the installer again.";
                    verified=false;exit.Enabled=true;go.Enabled=true;go.Text="Retry download";exit.Text="Close";
                }
            };
            dialog.ShowDialog();
            if(!installing){
                try{ File.Delete(file);File.Delete(file+".sig");Directory.Delete(dir); }catch(IOException){}catch(UnauthorizedAccessException){}
            }
            if(quit)Application.Exit();
        }
    }
}
