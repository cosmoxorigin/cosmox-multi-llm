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
        var option=new ToolStripMenuItem("Check daily for updates"){Checked=Enabled,CheckOnClick=true};
        option.CheckedChanged+=delegate{Registry.SetValue(Prefs,"Automatic",option.Checked?1:0);};
        menu.Items.Add(option);
        clock=new Timer{Interval=15000};
        clock.Tick+=delegate{
            clock.Interval=3600000;
            long last=Convert.ToInt64(Registry.GetValue(Prefs,"LastCheck",0L));
            if(Enabled && DateTime.UtcNow.Ticks-last>=TimeSpan.TicksPerDay) Check(false);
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
    static void Offer(WebClient web,Release release,string name){
        long size=Array.Find(release.assets,a=>a.name==name).size;
        using(var dialog=new Form{Text="Cosmox Multi LLM",ClientSize=new Size(460,335),BackColor=Color.FromArgb(248,247,244),
            FormBorderStyle=FormBorderStyle.FixedDialog,StartPosition=FormStartPosition.CenterScreen,MaximizeBox=false,MinimizeBox=false,
            Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath),Font=new Font("Segoe UI",10)}){
            var title=new Label{Text="Update available   "+release.tag_name,Bounds=new Rectangle(22,16,410,38),Font=new Font("Segoe UI Semibold",16)};
            var info=new Label{Text="Installed "+Current+"    /    "+(size/1048576d).ToString("0.0")+" MB",Bounds=new Rectangle(24,58,415,26)};
            var notes=new TextBox{Text=release.body??"No release notes.",ReadOnly=true,Multiline=true,ScrollBars=ScrollBars.Vertical,Bounds=new Rectangle(25,92,410,133),BackColor=Color.White,BorderStyle=BorderStyle.None};
            var bar=new ProgressBar{Bounds=new Rectangle(25,243,410,6)};
            var later=new Button{Text="Remind me later",Bounds=new Rectangle(23,272,155,40)};
            var go=new Button{Text="Update && restart",BackColor=Color.FromArgb(35,34,32),ForeColor=Color.White,FlatStyle=FlatStyle.Flat,Bounds=new Rectangle(260,272,175,40)};
            info.Text+="    /    Save your work first";
            dialog.Controls.AddRange(new Control[]{title,info,notes,bar,later,go});
            string dir=Path.Combine(Path.GetTempPath(),"Cosmox-"+Guid.NewGuid().ToString("N"));
            string file=Path.Combine(dir,name);
            string baseUrl="https://github.com/"+Repo+"/releases/download/"+release.tag_name+"/"+name;
            bool downloading=false,cancel=false;
            later.Click+=delegate{dialog.Close();};
            dialog.FormClosing+=(s,e)=>{if(downloading){cancel=true;web.CancelAsync();e.Cancel=true;}};
            go.Click+=async delegate{
                go.Enabled=false;
                try{
                    downloading=true; later.Text="Cancel";
                    Directory.CreateDirectory(dir);
                    await web.DownloadFileTaskAsync(baseUrl+".sig",file+".sig");
                    web.DownloadProgressChanged+=(s,e)=>{bar.Value=Math.Max(0,Math.Min(100,e.ProgressPercentage));info.Text="Downloading "+bar.Value+"%";};
                    await web.DownloadFileTaskAsync(baseUrl,file);
                    info.Text="Verifying signature...";
                    if(new FileInfo(file).Length!=size || !await Task.Run(()=>Valid(file)))throw new InvalidDataException("Signature verification failed. Update blocked.");
                    downloading=false;
                    if(cancel){dialog.Close();return;}
                    using(var locked=File.OpenRead(file)){
                        if(!Valid(file))throw new InvalidDataException("Signature changed. Update blocked.");
                        string args="/SILENT /SP- /NORESTART /COSMOXUPDATE=1 /DIR=\""+Application.StartupPath+"\"";
                        Process.Start(new ProcessStartInfo(file,args){UseShellExecute=true});
                    }
                    dialog.Close();
                }catch(Exception ex){
                    downloading=false; dialog.Close();
                    if(!cancel)Notice("Update stopped. "+ex.Message);
                }
            };
            dialog.ShowDialog();
        }
    }
}
