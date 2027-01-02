// SPDX-License-Identifier: MPL-2.0
// Executed only by tests/webview.ps1 in a private scratch directory. Load
// the packaged Host to exercise its embedded HTML and native bridge together.
using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

internal static class WebViewSmoke
{
    static Type host;
    static string data;
    static string file;
    static Form window;
    static CoreWebView2 web;

    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        var scratch = AppDomain.CurrentDomain.BaseDirectory;
        CoreWebView2Environment.SetLoaderDllFolderPath(scratch);
        host = Assembly.LoadFrom(Path.Combine(scratch, "Folio.exe")).GetType("Host", true);
        data = Directory.CreateDirectory(Path.Combine(scratch, "TestData")).FullName;
        file = Path.Combine(Directory.CreateDirectory(Path.Combine(scratch, "Sample")).FullName, "行程.md");
        File.WriteAllText(file, "unchanged");
        Application.Idle += Run;
        Application.Run();
    }

    static async void Run(object sender, EventArgs e)
    {
        Application.Idle -= Run;
        try
        {
            await Open("", false);
            await WaitFor("document.querySelector('#welcome-title') && document.querySelector('.alpine-folder').naturalWidth > 0");
            await Click("开始使用");
            await WaitFor("document.querySelector('#home-title') && localStorage.getItem('folio.welcome.v1') === '1'");
            await WaitFor("document.querySelector('.driver-popover-title')?.innerText === '打开本地文件夹' && " +
                "document.querySelector('[data-tour=open].driver-active-element')");
            await web.ExecuteScriptAsync("document.querySelector('.driver-popover-close-btn').click()");
            await WaitFor("!document.querySelector('.driver-popover')");
            await Click("体验示例");
            await WaitFor("document.querySelectorAll('.file-row').length === 8");
            await Click("退出示例");
            await WaitFor("document.querySelector('.empty-screen')");
            if (File.Exists(Path.Combine(data, "file-notes.json"))) throw new Exception("Example wrote real notes");
            Console.WriteLine("PASS: native welcome, bundled artwork and example");
            window.Close();

            await Open("", false);
            await WaitFor("document.querySelector('.empty-screen')");
            await WaitFor("document.querySelector('.home-content').getAnimations().every(a => a.playState === 'finished')");
            if (await web.ExecuteScriptAsync("!!document.querySelector('.driver-popover')") != "false")
                throw new Exception("Guide repeated on restart");
            Console.WriteLine("PASS: native first-use guide, dismissal and restart without repeating");
            window.Close();
            await Open(file, true);
            await WaitFor("document.querySelector('#quick-note-box:enabled')");
            await web.ExecuteScriptAsync(
                "const note = document.querySelector('#quick-note-box');" +
                "Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(note, '路线已确认');" +
                "note.dispatchEvent(new Event('input', {bubbles: true}))");
            await WaitFor("document.querySelector('#quick-note-box').value === '路线已确认'");
            await Click("取消");
            await Click("继续编辑");
            await WaitFor("document.querySelector('#quick-note-box').value === '路线已确认' && !document.querySelector('dialog[open]')");
            await Click("保存备注");
            for (int i = 0; !window.IsDisposed && i < 120; i++) await Task.Delay(50);
            if (!window.IsDisposed || File.ReadAllText(file) != "unchanged") throw new Exception("Unexpected quick save result");
            Console.WriteLine("PASS: returning home and quick save without modifying the file");

            var first = Directory.CreateDirectory(Path.Combine(data, "Drama")).FullName;
            var second = Directory.CreateDirectory(Path.Combine(first, "dramaApp")).FullName;
            await Open(first, true);
            await WaitFor("document.querySelector('#quick-note-box:enabled') && document.querySelector('.column-status:enabled')");
            await WaitFor("!document.querySelector('dialog[open]') && document.querySelector('.column-status[aria-checked=false]')?.title.includes('将打开')");
            if (Environment.GetEnvironmentVariable("FOLIO_TEST_COLUMNS") == "1")
            {
                await web.ExecuteScriptAsync("document.querySelector('.column-status').click()");
                await WaitFor("document.querySelector('.column-status:enabled[aria-checked=true] .column-state')?.innerText === '开'");
                await web.ExecuteScriptAsync("document.querySelector('.column-status').click()");
                await WaitFor("document.querySelector('.column-status:enabled[aria-checked=false] .column-state')?.innerText === '关'");
                Console.WriteLine("PASS: enable and disable Explorer comments in scratch parent directory");
            }
            await TypeDraft("草稿");
            RequestEdit(first, true);
            await WaitFor("document.querySelector('.quick-path').innerText.includes('当前文件夹') && document.querySelector('#quick-note-box').value === '草稿'");
            window.WindowState = FormWindowState.Minimized;
            RequestEdit(second, false);
            await WaitFor("document.querySelector('.quick-switch[open]')");
            if (window.WindowState == FormWindowState.Minimized) throw new Exception("Editor stayed minimized");
            await Click("取消");
            await WaitFor("!document.querySelector('dialog[open]') && document.querySelector('#quick-note-box').value === '草稿'");
            RequestEdit(second, false);
            await Click("保存并切换");
            await WaitFor("document.querySelector('h1').innerText === 'dramaApp' && document.querySelector('#quick-note-box:enabled').value === ''");
            await TypeDraft("不保存的内容");
            RequestEdit(first, true);
            await Click("不保存");
            await WaitFor("document.querySelector('h1').innerText === 'Drama' && document.querySelector('#quick-note-box:enabled').value === '草稿'");
            if (File.Exists(Path.Combine(second, "desktop.ini"))) throw new Exception("Discarded note was written");
            RequestEdit(file, false);
            await WaitFor("document.querySelector('#quick-note-box:enabled').value === '路线已确认' && !document.querySelector('.column-status')");
            await TypeDraft("保留这份草稿");
            RequestEdit(first, true);
            await WaitFor("document.querySelector('.quick-switch[open]')");
            // A conflicting edit from another window must block the switch.
            var noteFile = Path.Combine(data, "file-notes.json");
            var savedNotes = File.ReadAllBytes(noteFile);
            File.WriteAllText(noteFile, "{}");
            await Click("保存并切换");
            await WaitFor("!document.querySelector('dialog[open]') && document.querySelector('.form-error') && document.querySelector('#quick-note-box:enabled').value === '保留这份草稿'");
            File.WriteAllBytes(noteFile, savedNotes);
            RequestEdit(first, true);
            await Click("不保存");
            await WaitFor("document.querySelector('h1').innerText === 'Drama' && document.querySelector('#quick-note-box:enabled')");
            window.Close();
            Console.WriteLine("PASS: reuse editor, restore, same folder, cancel, save and switch, discard, folder to file, save conflict");

            await Open(Path.GetDirectoryName(file), false);
            await WaitFor("document.querySelector('.entry-note') && document.querySelector('.entry-note').innerText === '路线已确认'");
            var screen = await web.ExecuteScriptAsync("[innerWidth, innerHeight, devicePixelRatio, document.documentElement.dataset.theme]");
            Console.WriteLine("PASS: real folder loaded the quick edit through WebView2 " + screen);
            var browserExited = new TaskCompletionSource<bool>();
            var environment = web.Environment;
            environment.BrowserProcessExited += (s, args) => browserExited.TrySetResult(true);
            window.Close();
            await Task.WhenAny(browserExited.Task, Task.Delay(12000));
        }
        catch (Exception error)
        {
            Environment.ExitCode = 1;
            Console.Error.WriteLine(error);
        }
        finally
        {
            Application.ExitThread();
        }
    }

    static void RequestEdit(string path, bool current)
    {
        host.GetMethod("RequestEdit", BindingFlags.NonPublic | BindingFlags.Instance)
            .Invoke(window, new object[] { path, current });
    }

    static Task TypeDraft(string text)
    {
        return web.ExecuteScriptAsync("(() => { const box = document.querySelector('#quick-note-box');" +
            "Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(box, '" + text + "');" +
            "box.dispatchEvent(new Event('input', {bubbles:true})); })()");
    }

    static async Task Open(string path, bool quick)
    {
        web = null;
        window = (Form)Activator.CreateInstance(host, data, path, quick);
        window.StartPosition = FormStartPosition.Manual;
        window.Location = new Point(-32000, -32000);
        window.ShowInTaskbar = false;
        window.Opacity = 0;
        window.Show();
        var field = host.GetField("web", BindingFlags.NonPublic | BindingFlags.Instance);
        for (int i = 0; i < 300; i++)
        {
            web = (CoreWebView2)field.GetValue(window);
            if (web != null && web.Source == "https://project-notes.example/index.html") return;
            await Task.Delay(50);
        }
        throw new TimeoutException("WebView2 did not start.");
    }

    static async Task WaitFor(string expression)
    {
        for (int i = 0; i < 200; i++)
        {
            if (await web.ExecuteScriptAsync("Boolean(" + expression + ")") == "true") return;
            await Task.Delay(50);
        }
        throw new TimeoutException("WebView did not reach " + expression + " in " +
            await web.ExecuteScriptAsync("document.body.innerText.slice(0, 200)"));
    }

    static async Task Click(string label)
    {
        var button = "Array.from((document.querySelector('dialog[open]') || document).querySelectorAll('button')).find(el => el.getClientRects().length && el.innerText.trim() === '" + label + "')";
        await WaitFor(button);
        await web.ExecuteScriptAsync(button + ".click()");
    }
}
