using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

static class Tray {
    static string Url = "http://127.0.0.1:3001/";
    const string Startup = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static Process child;
    static bool Ready() {
        try {
            var req = WebRequest.Create(Url + "api/ping");
            req.Timeout = 750;
            req.Proxy = null;
            using (var r = req.GetResponse())
            using (var reader = new StreamReader(r.GetResponseStream()))
                return reader.ReadToEnd().Contains("\"status\":\"ok\"");
        } catch (WebException) { return false; }
    }
    static Workspace workspace;
    static bool smoke;
    static void Open() {
        if(workspace==null || workspace.IsDisposed) {
            Splash.Begin("Opening your workspace");
            workspace=new Workspace(Url,smoke);
        }
        workspace.SetGateway(Url);
        workspace.Show();
        if(workspace.WindowState==FormWindowState.Minimized) workspace.WindowState=FormWindowState.Normal;
        workspace.Activate();
    }
    static void Stop() {
        if (child != null && !child.HasExited) { child.Kill(); child.WaitForExit(5000); }
    }
    [STAThread]
    static int Main(string[] args) {
        smoke=Array.IndexOf(args,"--ui-check")>=0;
        bool check = Array.IndexOf(args, "--check") >= 0;
        bool stop = Array.IndexOf(args, "--stop") >= 0;
        string id = "Cosmox_" + Application.ExecutablePath.ToUpperInvariant().GetHashCode().ToString("X");
        bool owner;
        using(var instance = new Mutex(true,id,out owner))
        using(var show = new EventWaitHandle(false,EventResetMode.AutoReset,id+"_show"))
        using(var quit = new EventWaitHandle(false,EventResetMode.ManualReset,id+"_quit")) {
        if(stop) {
            if(!owner) { quit.Set(); try { if(!instance.WaitOne(12000)) return 2; } catch(AbandonedMutexException) {} }
            return 0;
        }
        bool background = Array.IndexOf(args, "--tray") >= 0;
        Directory.SetCurrentDirectory(AppDomain.CurrentDomain.BaseDirectory);
        try {
            string file = "gateway.port";
            int port = 3001, saved;
            if(File.Exists(file) && int.TryParse(File.ReadAllText(file),out saved) && saved>=1024 && saved<=65535) port=saved;
            if(!owner) {
                for(int i=0;i<100;i++){
                    if(File.Exists(file) && int.TryParse(File.ReadAllText(file),out saved)){
                        Url="http://127.0.0.1:"+saved+"/";
                        if(Ready()) break;
                    }
                    Thread.Sleep(200);
                }
                if(!Ready()) return 1;
                if (!check && !background) show.Set();
                return 0;
            }
            Application.EnableVisualStyles();
            if(!check && !background) Splash.Begin("Starting local gateway");
            var node = Path.GetFullPath("node.exe");
            var info = new ProcessStartInfo(File.Exists(node) ? node : "node.exe", "dist/index.js") {
                WorkingDirectory = Path.GetFullPath("server"),
                UseShellExecute = false, CreateNoWindow = true
            };
            for(int attempt=0;attempt<128;attempt++,port=port==65535?3001:port+1) {
            var listener = new System.Net.Sockets.TcpListener(IPAddress.Loopback,port);
            try { listener.ExclusiveAddressUse=true; listener.Start(); }
            catch(System.Net.Sockets.SocketException) { continue; }
            finally { listener.Stop(); }
            Url = "http://127.0.0.1:"+port+"/";
            info.EnvironmentVariables["PORT"] = port.ToString();
            child = Process.Start(info);
            if(!check && !background && workspace==null){
                workspace=new Workspace(Url,smoke);
                workspace.Prepare();
            }
            var startupTime=Stopwatch.StartNew();
            bool online=false;
            while(!child.HasExited && startupTime.ElapsedMilliseconds<20000){
                var ping=System.Threading.Tasks.Task.Run(()=>Ready());
                while(!ping.IsCompleted){Application.DoEvents();Thread.Sleep(15);}
                if(ping.Result){online=true;break;}
                Application.DoEvents();Thread.Sleep(35);
            }
            if(!child.HasExited && online)break;
            if (child.HasExited && Ready()) continue;
            throw new Exception("Gateway startup failed on port "+port+".");
            }
            if(child==null || child.HasExited) throw new Exception("No available gateway port found.");
            File.WriteAllText(file,port.ToString());
            if (check) return 0;

            using(var tray = new NotifyIcon()) {
                tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                tray.Text = "Cosmox Multi LLM | "+port;
                var menu = new ContextMenuStrip();
                menu.Items.Add("Open Cosmox", null, delegate { Open(); });
                menu.Items.Add("Copy API URL ("+port+")", null, delegate { Clipboard.SetText(Url+"v1"); });
                var startup = new ToolStripMenuItem("Start at sign-in");
                using(var k=Registry.CurrentUser.OpenSubKey(Startup))
                    startup.Checked = k != null && k.GetValue("CosmoxMultiLLM") != null;
                startup.Click += delegate {
                    using(var k=Registry.CurrentUser.CreateSubKey(Startup)) {
                        if (startup.Checked) k.DeleteValue("CosmoxMultiLLM",false);
                        else k.SetValue("CosmoxMultiLLM","\"" + Application.ExecutablePath + "\" --tray");
                        startup.Checked = !startup.Checked;
                    }
                };
                menu.Items.Add(startup);
                Updates.TrayIcon=tray;
                if(!smoke) Updates.Attach(menu);
                menu.Items.Add("Quit and stop server", null, delegate { Application.Exit(); });
                tray.ContextMenuStrip = menu;
                tray.DoubleClick += delegate { Open(); };
                tray.Visible = true;
                var timer = new System.Windows.Forms.Timer { Interval=400 };
                timer.Tick += delegate { if (quit.WaitOne(0) || child.HasExited) Application.Exit(); else if(show.WaitOne(0)) Open(); };
                timer.Start();
                if (!background) Open();
                Application.Run();
                tray.Visible = false;
                timer.Dispose();
                if(smoke) return Workspace.Result;
            }
            return 0;
        } catch(Exception e) {
            Splash.End();
            if (!check) MessageBox.Show(e.Message, "Cosmox Multi LLM");
            return 1;
        } finally { Splash.End(); Stop(); if(owner) instance.ReleaseMutex(); }
        }
    }
}
