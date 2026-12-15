using System;
using System.IO;
using System.Web.Script.Serialization;
[assembly:System.Reflection.AssemblyVersion("1.0.0.0")]
static class UpdateTests {
    static void Require(bool result){if(!result)throw new Exception("Update assertion failed");}
    static void Main(string[] args){
        string file=args[0], name=Path.GetFileName(file);
        string tag="v"+name.Replace("Cosmox-Multi-LLM-Setup-","").Replace("-x64.exe","");
        Require(Updates.Newer(tag) && Updates.Newer("v1.0.10"));
        foreach(var t in new[]{"v1.0.0","v0.9.9","v1.1.0-rc","v1.1.1/other",null})Require(!Updates.Newer(t));
        var r=new JavaScriptSerializer().Deserialize<Updates.Release>("{\"tag_name\":\""+tag+"\",\"assets\":[{\"name\":\""+name+"\",\"size\":100},{\"name\":\""+name+".sig\",\"size\":384}]}");
        Require(Updates.Installer(r)==name);
        r.prerelease=true;Require(Updates.Installer(r)==null);r.prerelease=false;
        r.assets[1].size=0;
        try{Updates.Installer(r);throw new Exception("Missing signature accepted");}catch(InvalidDataException){}
        Require(Updates.Valid(file));
        string temp=Path.Combine(Path.GetTempPath(),Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        string bad=Path.Combine(temp,name);
        File.Copy(file+".sig",bad+".sig");
        File.WriteAllText(bad,"tampered");
        Require(!Updates.Valid(bad));
        File.Delete(bad);File.Delete(bad+".sig");Directory.Delete(temp);
        Console.WriteLine("Version, release parsing, missing signature, valid installer and tamper tests passed.");
    }
}
