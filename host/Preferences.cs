// SPDX-License-Identifier: MPL-2.0
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

internal static class SharedWrites
{
    internal static T WithLock<T>(Func<T> op)
    {
        using(var mutex=new Mutex(false,@"Local\ProjectNotesLite.Files-v1")) {
            try { if(!mutex.WaitOne(10000))throw new IOException("另一个备注窗口正在保存，请重试。"); }
            catch(AbandonedMutexException){}
            try{return op();}finally{mutex.ReleaseMutex();}
        }
    }
}
internal sealed class Preferences
{
    public const string DeepUrl="https://api.deepseek.com/chat/completions";
    public sealed class Profile { public string Url{get;set;} public string Model{get;set;} public string Secret{get;set;} }
    public sealed class Config {
        public string Active{get;set;}
        public string Prompt{get;set;}
        public Dictionary<string,Profile> Profiles{get;set;}
        public Config(){Active="deepseek";Profiles=new Dictionary<string,Profile>{{"deepseek",new Profile{Url=DeepUrl,Model="deepseek-flash"}},{"custom",new Profile{Url="",Model=""}}};}
    }
    readonly string location;
    internal Preferences(string dir){location=Path.Combine(dir,"model-settings.json");}
    Config Load(){return File.Exists(location)?new JavaScriptSerializer().Deserialize<Config>(File.ReadAllText(location)):new Config();}
    internal object Describe(){
        var c=Load();var p=c.Profiles[c.Active];
        return new {
            active=c.Active,
            prompt=EffectivePrompt(c),
            defaultPrompt=Summary.Instruction,
            ready=!string.IsNullOrWhiteSpace(p.Model)&&(c.Active=="custom"||!string.IsNullOrEmpty(p.Secret)),
            profiles=c.Profiles.ToDictionary(x=>x.Key,x=>new {url=x.Value.Url,model=x.Value.Model,hasKey=!string.IsNullOrEmpty(x.Value.Secret)})
        };
    }
    static string EffectivePrompt(Config c) {
        return string.IsNullOrWhiteSpace(c.Prompt) ? Summary.Instruction : c.Prompt;
    }
    void Update(Action<Config> change) {
        SharedWrites.WithLock(() => {
            var config = Load();
            change(config);
            Directory.CreateDirectory(Path.GetDirectoryName(location));
            var temp = location + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try {
                File.WriteAllText(temp, new JavaScriptSerializer().Serialize(config));
                if (File.Exists(location)) File.Replace(temp, location, null);
                else File.Move(temp, location);
            } finally { if (File.Exists(temp)) File.Delete(temp); }
            return true;
        });
    }
    internal void ResetPrompt() {
        Update(c => c.Prompt = null);
    }
    internal void Save(string provider,string url,string model,string key,string prompt){
        if(provider!="deepseek"&&provider!="custom")throw new ArgumentException("请选择服务商。");
        url=provider=="deepseek"?DeepUrl:(url??"").Trim();
        if(url.TrimEnd('/').EndsWith("/v1",StringComparison.OrdinalIgnoreCase)) url=url.TrimEnd('/')+"/chat/completions";
        url=AiSettings.CheckEndpoint(url).AbsoluteUri;
        if(string.IsNullOrWhiteSpace(model))throw new ArgumentException("请输入模型名称。");
        if (string.IsNullOrWhiteSpace(prompt) || prompt.Length > 4000)
            throw new ArgumentException("提示词不能为空，最多 4000 字。");
        Update(c => {
            var p=c.Profiles[provider];
            if(p.Url!=url)p.Secret=null;
            if(key!=null){if(key.IndexOfAny(new[]{'\n','\r'})>=0)throw new ArgumentException("密钥格式无效。");
                p.Secret=string.IsNullOrWhiteSpace(key)?null:Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(key.Trim()),null,DataProtectionScope.CurrentUser));}
            p.Model=model.Trim();p.Url=url;c.Active=provider;
            c.Prompt = prompt.Trim() == Summary.Instruction ? null : prompt.Trim();
        });
    }
    internal AiSettings Current(){
        var c=Load();var p=c.Profiles[c.Active];
        if(string.IsNullOrWhiteSpace(p.Model)||(c.Active=="deepseek"&&string.IsNullOrEmpty(p.Secret)))throw new InvalidOperationException("请先在模型设置中配置 AI 服务。");
        return new AiSettings{Url=p.Url,Model=p.Model,Prompt=EffectivePrompt(c),Key=string.IsNullOrEmpty(p.Secret)?"":Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(p.Secret),null,DataProtectionScope.CurrentUser))};
    }
}
