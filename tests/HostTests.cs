// SPDX-License-Identifier: MPL-2.0
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

internal static class HostTests
{
    static void Check(bool pass, string test)
    {
        if (!pass) throw new Exception(test);
    }

    [STAThread]
    static int Main()
    {
        var root = Directory.CreateDirectory(Path.Combine(Path.GetFullPath("bin"), "notes-test-" + Guid.NewGuid().ToString("N")));
        try
        {
            Storage(root);
            Prompt(root);
            Console.WriteLine("PASS: desktop.ini, shell property, conflicts, local file notes, prompt settings and loopback AI");
            return 0;
        }
        catch (Exception error) { Console.Error.WriteLine(error); return 1; }
        finally
        {
            foreach (var file in root.GetFiles("*", SearchOption.AllDirectories)) file.Attributes = FileAttributes.Normal;
            foreach (var folder in root.GetDirectories()) folder.Attributes = FileAttributes.Normal;
            root.Delete(true);
        }
    }

    static void Storage(DirectoryInfo root)
    {
        string folder = root.CreateSubdirectory("报表 归档").FullName;
        string ini = Path.Combine(folder, "desktop.ini");
        string previous = "";
        foreach (string value in new [] { "第一条", "第二条", "ABC+中文", "", "清空后重新保存", "创建季度报表", new string('测',200), "" })
        {
            NoteStore.SaveFolderNote(folder, value, previous);
            Check(NoteStore.FolderNote(folder) == value, "read after save");
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
            dynamic dir = shell.NameSpace(root.FullName);
            var actual = dir.ParseName(Path.GetFileName(folder)).ExtendedProperty("System.Comment") as string;
            Check((actual ?? "") == value, "System.Comment mismatch " + actual);
            previous = value;
        }
        Check(!File.ReadAllText(ini).Contains("InfoTip="), "stale compatibility tip");
        File.SetAttributes(ini, FileAttributes.Normal);
        File.WriteAllText(ini, "[.ShellClassInfo]\r\nIconResource=shell32.dll,3\r\nInfoTip=old\r\n[Other]\r\nInfoTip=keep\r\n", Encoding.UTF8);
        File.SetAttributes(folder, FileAttributes.System | FileAttributes.Directory);
        NoteStore.SaveFolderNote(folder, "新备注", "old");
        var text = File.ReadAllText(ini);
        Check(text.Contains("IconResource=shell32.dll,3") && text.Contains("InfoTip=keep"), "unrelated ini keys");
        Check((File.GetAttributes(folder) & FileAttributes.System) != 0, "folder attributes");
        bool conflict = false;
        try { NoteStore.SaveFolderNote(folder, "过期覆盖", "old"); }
        catch (IOException) { conflict = true; }
        Check(conflict && NoteStore.FolderNote(folder) == "新备注", "optimistic lock");
        var store = new NoteStore(root.FullName);
        var file = Path.Combine(root.FullName, "记录.txt");
        File.WriteAllText(file, "keep");
        store.SaveFileNote(file, "仅本机");
        Check(store.FileNotes()[file] == "仅本机", "file note");
        store.SaveFileNote(file, "");
        Check(!store.FileNotes().ContainsKey(file) && File.ReadAllText(file) == "keep", "clear file note");
    }

    static void Prompt(DirectoryInfo root)
    {
        var settings = new Preferences(root.FullName);
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        try
        {
            string url = "http://127.0.0.1:" + ((IPEndPoint)listener.LocalEndpoint).Port + "/v1";
            settings.Save("custom", url, "test", "test-only", "只描述核心用途");
            var reloaded = new Preferences(root.FullName);
            var custom = reloaded.Current();
            Check(custom.Prompt == "只描述核心用途", "prompt persistence");
            Check(!new JavaScriptSerializer().Serialize(reloaded.Describe()).Contains("test-only"), "secret exposure");
            Check(Generate(listener, custom, "按自定义格式：整理销售明细") == "按自定义格式：整理销售明细", "custom prompt");
            reloaded.ResetPrompt();
            var defaults = settings.Current();
            Check(defaults.Prompt == Summary.Instruction && defaults.Key == "test-only" && defaults.Model == "test", "reset");
            Check(Generate(listener, defaults, "备注：归档销售报表。\n2. 展示图表") == "归档销售报表", "short prompt");
            Check(Summary.Clean("<think>分析</think>\n**批量压缩图片**", true) == "批量压缩图片", "markup");
            var empty = root.CreateSubdirectory("空目录");
            Check(Summary.Evidence(empty.FullName, new Dictionary<string,string>()).Contains("确认是空目录"), "empty");
            File.WriteAllText(Path.Combine(empty.FullName, "private.key"), "sensitive");
            var evidence = Summary.Evidence(empty.FullName, new Dictionary<string,string>());
            Check(!evidence.Contains("private.key") && !evidence.Contains("确认是空目录"), "filtered files");
        }
        finally { listener.Stop(); }
    }

    static string Generate(TcpListener listener, AiSettings settings, string reply)
    {
        var request = Task.Run(() => {
            using (var client = listener.AcceptTcpClient())
            using (var stream = client.GetStream())
            {
                stream.ReadTimeout = 5000;
                var header = new StringBuilder();
                while (!header.ToString().EndsWith("\r\n\r\n"))
                {
                    int ch = stream.ReadByte();
                    if (ch < 0) throw new EndOfStreamException();
                    header.Append((char)ch);
                }
                int size = 0;
                foreach (var line in header.ToString().Split('\n'))
                    if (line.StartsWith("Content-Length:", StringComparison.OrdinalIgnoreCase)) size = int.Parse(line.Substring(15));
                var bytes = new BinaryReader(stream).ReadBytes(size);
                var json = new JavaScriptSerializer();
                var body = Encoding.UTF8.GetBytes(json.Serialize(new { choices = new [] { new { message = new { content = reply } } } }));
                var head = Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: " + body.Length + "\r\n\r\n");
                stream.Write(head, 0, head.Length);
                stream.Write(body, 0, body.Length);
                return Encoding.UTF8.GetString(bytes);
            }
        });
        using (var cancel = new CancellationTokenSource(10000))
        {
            var generated = Summary.Generate(settings, "合成测试数据", cancel.Token).GetAwaiter().GetResult();
            Check(request.Result.Contains(new JavaScriptSerializer().Serialize(settings.Prompt)), "outgoing prompt");
            return generated;
        }
    }
}
