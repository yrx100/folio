// SPDX-License-Identifier: MPL-2.0
using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Windows.Forms;
using System.Reflection;
using System.Collections.Generic;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.VisualBasic.ApplicationServices;

internal static class Start
{
    internal static Stream Resource(string name)
    {
        return Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
    }

    [STAThread]
    static void Main(string[] args)
    {
        System.Net.ServicePointManager.SecurityProtocol = System.Net.SecurityProtocolType.Tls12;
        Application.EnableVisualStyles();
        if (args.Length == 2 && (args[0] == "--install-extension" || args[0] == "--repair-extension"))
        {
            try
            {
                if (!ShellMenu.ElevatedInstall(Application.ExecutablePath, args[1], args[0] == "--repair-extension"))
                    Environment.ExitCode = 1;
            }
            catch (Exception) { Environment.ExitCode = 1; }
            return;
        }
        if (args.Length == 1 && (args[0] == "--register-menu" || args[0] == "--register-menu-silent" || args[0] == "--remove-menu"))
        {
            bool silent = args[0] == "--register-menu-silent";
            try
            {
                string status = ShellMenu.Set(args[0] != "--remove-menu", Application.ExecutablePath, false, !silent);
                if (status == "classic" && Environment.OSVersion.Version.Build >= 22000) Environment.ExitCode = 2;
            }
            catch (Exception error)
            {
                Console.Error.WriteLine(error.Message);
                if (!silent && args[0] == "--register-menu")
                    MessageBox.Show(error.Message + "\r\n可在「设置 → 资源管理器」中修复一级菜单。", "Folio");
                Environment.ExitCode = 1;
            }
            return;
        }
        bool quick = args.Length == 2 && (args[0] == "--edit" || args[0] == "--edit-current");
        bool first;
        using (new Mutex(true, quick ? null : @"Local\ProjectNotesLite-f30f99", out first))
        {
            if (!first && !quick)
            {
                MessageBox.Show("请先保存备注并关闭已打开的 Folio 窗口。", "Folio");
                return;
            }
            var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ProjectNotesLite");
            var runtime = Path.Combine(data, "runtime", typeof(Start).Assembly.ManifestModule.ModuleVersionId.ToString("N"));
            try
            {
                Directory.CreateDirectory(runtime);
                SharedWrites.WithLock(() =>
                {
                    foreach (var name in new[] { "Microsoft.Web.WebView2.Core.dll", "WebView2Loader.dll" })
                    {
                        string dest = Path.Combine(runtime, name);
                        using (var src = Resource(name))
                        {
                            if (File.Exists(dest) && new FileInfo(dest).Length == src.Length) continue;
                            var tmp = dest + ".new";
                            using (var dst = File.Create(tmp)) src.CopyTo(dst);
                            if (File.Exists(dest)) File.Replace(tmp, dest, null);
                            else File.Move(tmp, dest);
                        }
                    }
                    return true;
                });
                AppDomain.CurrentDomain.AssemblyResolve += (s, e) =>
                    new AssemblyName(e.Name).Name == "Microsoft.Web.WebView2.Core"
                        ? Assembly.LoadFrom(Path.Combine(runtime, "Microsoft.Web.WebView2.Core.dll"))
                        : null;
                Run(data, runtime, args, quick);
            }
            catch (Exception e)
            {
                MessageBox.Show(e.Message, "无法打开 Folio");
            }
        }
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    static void Run(string data, string runtime, string[] args, bool quick)
    {
        CoreWebView2Environment.SetLoaderDllFolderPath(runtime);
        if (quick)
            new QuickApplication(data).Run(new[] { args[0], Path.GetFullPath(args[1]) });
        else
            Application.Run(new Host(data, args.Length > 0 ? args[0] : ""));
    }
}

// The framework forwards subsequent launches to the first editor's UI thread,
// independently of the main workspace window.
internal sealed class QuickApplication : WindowsFormsApplicationBase
{
    readonly string data;

    internal QuickApplication(string data)
    {
        this.data = data;
        IsSingleInstance = true;
        SaveMySettingsOnExit = false;
        GrantEditorActivation();
    }

    [DllImport("user32.dll")]
    static extern bool AllowSetForegroundWindow(int processId);

    static void GrantEditorActivation()
    {
        // Explorer gives foreground permission to the newly launched process.
        // Forward it before the framework delivers the command to the existing editor.
        using (var self = System.Diagnostics.Process.GetCurrentProcess())
        foreach (var other in System.Diagnostics.Process.GetProcessesByName(self.ProcessName))
        using (other)
        {
            try
            {
                if (other.Id != self.Id && other.SessionId == self.SessionId &&
                    other.MainWindowTitle.EndsWith(" · 修改备注", StringComparison.Ordinal) &&
                    string.Equals(other.MainModule.FileName, Application.ExecutablePath, StringComparison.OrdinalIgnoreCase))
                    AllowSetForegroundWindow(other.Id);
            }
            catch (InvalidOperationException) { } // The other window may have just closed.
            catch (System.ComponentModel.Win32Exception) { } // An inaccessible process isn't our editor.
        }
    }

    protected override void OnCreateMainForm()
    {
        MainForm = new Host(data, CommandLineArgs[1], true)
        {
            CurrentFolder = CommandLineArgs[0] == "--edit-current"
        };
    }

    protected override void OnStartupNextInstance(StartupNextInstanceEventArgs e)
    {
        e.BringToForeground = true;
        ((Host)MainForm).RequestEdit(e.CommandLine[1], e.CommandLine[0] == "--edit-current");
        base.OnStartupNextInstance(e);
    }
}

internal sealed class Host : Form
{
    const string AppOrigin = "https://project-notes.example/";
    const string HomePage = AppOrigin + "index.html";
    readonly string data;
    string root;
    readonly NoteStore notes;
    readonly Preferences preferences;
    readonly bool quick;
    internal bool CurrentFolder { get; set; }
    bool quickReady, pendingCurrent;
    string pendingPath;
    readonly IntPtr launchWindow;
    CoreWebView2Controller controller;
    CoreWebView2 web;
    CancellationTokenSource send;
    bool dirty, picking, disposed, isDark, saving;
    FormWindowState lastState;

    [StructLayout(LayoutKind.Sequential)]
    struct RECT { public int left, top, right, bottom; }

    [StructLayout(LayoutKind.Sequential)]
    struct NCCALCSIZE_PARAMS
    {
        public RECT rgrc0, rgrc1, rgrc2;
        public IntPtr lppos;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct Margins { public int left, right, top, bottom; }

    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    [DllImport("dwmapi.dll")]
    static extern int DwmExtendFrameIntoClientArea(IntPtr hwnd, ref Margins margins);

    [DllImport("user32.dll")]
    static extern int GetSystemMetrics(int nIndex);

    [DllImport("user32.dll")]
    static extern uint GetDpiForWindow(IntPtr hwnd);

    [DllImport("user32.dll")]
    static extern int GetSystemMetricsForDpi(int nIndex, uint dpi);

    [DllImport("user32.dll")]
    static extern bool IsZoomed(IntPtr hwnd);

    [DllImport("user32.dll")]
    static extern bool IsIconic(IntPtr hwnd);

    [DllImport("user32.dll")]
    static extern IntPtr GetForegroundWindow();

    int SystemMetricForWindow(int index)
    {
        try
        {
            uint dpi = GetDpiForWindow(Handle);
            if (dpi > 0) return GetSystemMetricsForDpi(index, dpi);
        }
        catch { }
        return GetSystemMetrics(index);
    }

    void ApplyWindowChrome(bool dark)
    {
        isDark = dark;
        BackColor = dark ? Color.FromArgb(0x14, 0x18, 0x21) : Color.FromArgb(0xf0, 0xf3, 0xfa);
        if (!IsHandleCreated) return;
        try
        {
            int darkFlag = dark ? 1 : 0;
            DwmSetWindowAttribute(Handle, 20, ref darkFlag, sizeof(int)); // DWMWA_USE_IMMERSIVE_DARK_MODE

            int corner = 2; // DWMWCP_ROUND (Windows 11 rounded corners)
            DwmSetWindowAttribute(Handle, 33, ref corner, sizeof(int));

            int borderColor = unchecked((int)0xFFFFFFFE); // DWMWA_COLOR_NONE
            DwmSetWindowAttribute(Handle, 34, ref borderColor, sizeof(int));

            // A glass strip in the WebView client can turn black on activation.
            var margins = new Margins();
            DwmExtendFrameIntoClientArea(Handle, ref margins);
        }
        catch { }
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        ApplyWindowChrome(isDark);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0x0086 && !IsIconic(m.HWnd)) // WM_NCACTIVATE
        {
            // Keep DWM activation and shadows without painting the stock frame.
            m.LParam = new IntPtr(-1);
            DefWndProc(ref m);
            return;
        }
        // WM_NCCALCSIZE: remove native titlebar while preserving Windows 10/11 invisible outer resize borders.
        if (m.Msg == 0x0083)
        {
            if (m.WParam != IntPtr.Zero)
            {
                var p = (NCCALCSIZE_PARAMS)Marshal.PtrToStructure(m.LParam, typeof(NCCALCSIZE_PARAMS));
                int pad = SystemMetricForWindow(92); // SM_CXPADDEDBORDER
                int frameX = SystemMetricForWindow(32) + pad; // SM_CXSIZEFRAME
                int frameY = SystemMetricForWindow(33) + pad; // SM_CYSIZEFRAME

                p.rgrc0.left += frameX;
                p.rgrc0.right -= frameX;
                p.rgrc0.bottom -= frameY;
                if (IsZoomed(Handle))
                {
                    p.rgrc0.top += frameY;
                }
                Marshal.StructureToPtr(p, m.LParam, false);
            }
            m.Result = IntPtr.Zero;
            return;
        }
        base.WndProc(ref m);
    }

    void LayoutWebView()
    {
        if (controller == null || WindowState == FormWindowState.Minimized) return;
        // Fill 100% of the visible client area edge-to-edge — zero white border seam around dialogs or backdrops.
        controller.Bounds = new Rectangle(0, 0, Math.Max(1, ClientSize.Width), Math.Max(1, ClientSize.Height));
    }

    // The manifest opts into system DPI awareness. WinForms uses physical
    // pixels here, while WebView2 lays out the interface in logical pixels.
    void SetInitialBounds(bool editor)
    {
        double scale;
        using (var screen = Graphics.FromHwnd(IntPtr.Zero)) scale = screen.DpiX / 96.0;
        var area = Screen.PrimaryScreen.WorkingArea;
        var min = editor ? new Size(440, 370) : new Size(790, 530);
        var ideal = editor ? new Size(510, 410) : new Size(1260, 800);
        MinimumSize = new Size(
            Math.Min((int)Math.Ceiling(min.Width * scale), area.Width),
            Math.Min((int)Math.Ceiling(min.Height * scale), area.Height));
        ClientSize = new Size(
            Math.Max(1, Math.Min((int)Math.Round(ideal.Width * scale), area.Width - 48)),
            Math.Max(1, Math.Min((int)Math.Round(ideal.Height * scale), area.Height - 64)));
    }

    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 32000000 };

    public Host(string dir, string initial, bool quick = false)
    {
        data = dir;
        notes = new NoteStore(dir);
        root = Directory.Exists(initial) ? Path.GetFullPath(initial) : "";
        preferences = new Preferences(dir);
        this.quick = quick;
        if (quick)
        {
            launchWindow = GetForegroundWindow();
            root = EditPath(initial);
        }
        Text = quick ? root + " · 修改备注" : "Folio";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        FormBorderStyle = FormBorderStyle.Sizable;
        ControlBox = true;
        MinimizeBox = true;
        MaximizeBox = !quick;
        StartPosition = FormStartPosition.CenterScreen;
        SetInitialBounds(quick);
        try
        {
            isDark = (int)Microsoft.Win32.Registry.GetValue(
                @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
                "AppsUseLightTheme", 1) == 0;
        }
        catch { }
        ApplyWindowChrome(isDark);
        Shown += async delegate { await Init(); };
        Resize += delegate
        {
            LayoutWebView();
            if (lastState == WindowState) return;
            lastState = WindowState;
            if (web != null && web.Source == HomePage)
                Reply(new { @event = "windowState", maximized = WindowState == FormWindowState.Maximized });
        };
        Activated += delegate
        {
            if (controller != null) controller.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
            if (web != null && web.Source == HomePage) Reply(new { @event = "activate" });
        };
        FormClosing += (s, e) =>
        {
            if (saving) { e.Cancel = true; return; }
            if (dirty && MessageBox.Show(this, "关闭窗口并放弃未保存的修改？", "未保存的修改", MessageBoxButtons.OKCancel) != DialogResult.OK)
                e.Cancel = true;
        };
        FormClosed += delegate
        {
            disposed = true;
            if (send != null) send.Cancel();
            if (web != null) web.WebMessageReceived -= Receive;
            if (controller != null) controller.Close();
        };
    }

    static string EditPath(string input)
    {
        var path = Path.GetFullPath(input);
        if (!File.Exists(path) && !Directory.Exists(path)) throw new IOException("目标已移动或删除。");
        return path.Length > Path.GetPathRoot(path).Length ? path.TrimEnd('\\') : path;
    }

    internal void RequestEdit(string input, bool current)
    {
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Activate();
        try
        {
            var path = EditPath(input);
            if (path.Equals(root, StringComparison.OrdinalIgnoreCase))
            {
                pendingPath = null;
                CurrentFolder = current;
            }
            else
            {
                pendingPath = path;
                pendingCurrent = current;
            }
            NotifyEditor();
        }
        catch (Exception ex) { MessageBox.Show(this, ex.Message, "无法修改备注"); }
    }

    void NotifyEditor()
    {
        if (quickReady)
            Reply(new { @event = "quickTarget", path = pendingPath, currentFolder = CurrentFolder });
    }

    object Boot(string root, bool currentFolder)
    {
        return new { root, quick, dir = Directory.Exists(root), currentFolder,
            parent = quick ? Path.GetDirectoryName(root) : null, settings = preferences.Describe() };
    }

    async Task Init()
    {
        try
        {
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(data, "WebView"), null);
            controller = await env.CreateCoreWebView2ControllerAsync(Handle);
            controller.DefaultBackgroundColor = BackColor;
            web = controller.CoreWebView2;
            LayoutWebView();
            web.Settings.IsNonClientRegionSupportEnabled = true;
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
            web.Settings.AreHostObjectsAllowed = false;
            web.AddWebResourceRequestedFilter(AppOrigin + "*", CoreWebView2WebResourceContext.All);
            web.WebResourceRequested += (s, e) =>
            {
                bool home = e.Request.Uri == HomePage && e.Request.Method == "GET";
                e.Response = env.CreateWebResourceResponse(
                    home ? Start.Resource("index.html") : Stream.Null,
                    home ? 200 : 404,
                    home ? "OK" : "Not Found",
                    "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
            };
            web.NavigationStarting += (s, e) => { if (e.Uri != HomePage) e.Cancel = true; };
            bool firstPage = true;
            web.NavigationCompleted += (s, e) =>
            {
                if (!e.IsSuccess && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
                    MessageBox.Show(this, "首页加载失败：" + e.WebErrorStatus, Text);
                // Explorer can restore its own focus while closing the menu.
                // Activate once when ready, only if the user hasn't switched away.
                if (firstPage && e.IsSuccess && quick && !disposed && WindowState != FormWindowState.Minimized)
                {
                    IntPtr foreground = GetForegroundWindow();
                    if (foreground == launchWindow || foreground == Handle)
                    {
                        Activate();
                        if (GetForegroundWindow() == Handle)
                            controller.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
                    }
                }
                firstPage = false;
            };
            web.NewWindowRequested += (s, e) => { e.Handled = true; };
            web.WebMessageReceived += Receive;
            web.Navigate(HomePage);
        }
        catch (Exception e)
        {
            MessageBox.Show(this, "界面需要 Microsoft Edge WebView2 Runtime。\r\n" + e.Message, Text);
            Close();
        }
    }

    public sealed class Req
    {
        public int id { get; set; }
        public string op { get; set; }
        public string path { get; set; }
        public string value { get; set; }
        public string original { get; set; }
        public string[] paths { get; set; }
        public string provider { get; set; }
        public string url { get; set; }
        public string model { get; set; }
        public string key { get; set; }
        public string prompt { get; set; }
    }

    async void Receive(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (e.Source != HomePage) return;
        int id = 0;
        try
        {
            var q = json.Deserialize<Req>(e.WebMessageAsJson);
            id = q.id;
            var result = await Dispatch(q);
            Reply(new { id, ok = true, value = result });
        }
        catch (Exception ex)
        {
            Reply(new { id, ok = false, error = ex is OperationCanceledException ? "生成已取消或超时。" : ex.Message });
        }
    }

    void Reply(object dataObject)
    {
        if (!disposed) web.PostWebMessageAsJson(json.Serialize(dataObject));
    }

    static void RejectReparseAncestors(string path)
    {
        for (string p = path; p != null; p = Path.GetDirectoryName(p))
            if ((File.GetAttributes(p) & FileAttributes.ReparsePoint) != 0)
                throw new IOException("请打开链接指向的实际位置。");
    }

    string Safe(string input)
    {
        if (string.IsNullOrWhiteSpace(input) || root.Length == 0) throw new IOException("请先打开目录。");
        string path = Path.GetFullPath(input);
        if (quick && !string.Equals(path, root, StringComparison.OrdinalIgnoreCase))
            throw new IOException("此窗口仅编辑所选项。");
        string prefix = root.TrimEnd('\\') + "\\";
        if (!path.Equals(root, StringComparison.OrdinalIgnoreCase) && !path.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            throw new IOException("路径位于当前工作目录之外。");
        RejectReparseAncestors(path);
        return path;
    }

    string Read(string path, Dictionary<string, string> files)
    {
        if (Directory.Exists(path)) return NoteStore.FolderNote(path);
        string n;
        return files.TryGetValue(path, out n) ? n : "";
    }

    async Task<object> Dispatch(Req q)
    {
        switch (q.op)
        {
            case "init":
                return Boot(root, CurrentFolder);
            case "quickReady":
                quickReady = quick;
                NotifyEditor();
                return null;
            case "cancelSwitch":
                if (pendingPath == q.path) pendingPath = null;
                return null;
            case "switchQuick":
                // Only accept a path supplied by a new Explorer launch.
                if (!quick || saving || send != null || pendingPath == null || pendingPath != q.path)
                    throw new IOException("切换请求已更改，请重试。");
                var target = EditPath(pendingPath);
                RejectReparseAncestors(target);
                var boot = Boot(target, pendingCurrent);
                root = target;
                CurrentFolder = pendingCurrent;
                pendingPath = null;
                dirty = quickReady = false;
                Text = root + " · 修改备注";
                return boot;
            case "getSettings":
                return preferences.Describe();
            case "resetPrompt":
                preferences.ResetPrompt();
                return preferences.Describe();
            case "menu":
                return await Task.Run(() => ShellMenu.Status(Application.ExecutablePath));
            case "setMenu":
                return await Task.Run(() => ShellMenu.Set(q.value == "on" || q.value == "repair", Application.ExecutablePath, q.value == "repair"));
            case "theme":
                ApplyWindowChrome(q.value == "dark");
                if (controller != null) controller.DefaultBackgroundColor = BackColor;
                return null;
            case "close":
                // Custom title bars ask in the page. Alt+F4 and system close
                // still go through the native FormClosing safeguard.
                if (quick && q.value == "saved" && pendingPath != null) return false;
                if (q.value == "confirmed" && !saving) dirty = false;
                BeginInvoke(new Action(Close));
                return null;
            case "window":
                if (q.value == "minimize") WindowState = FormWindowState.Minimized;
                if (q.value == "maximize" && !quick)
                    WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized;
                return WindowState == FormWindowState.Maximized;
            case "pick":
                if (quick || picking) return null;
                picking = true;
                try
                {
                    string selected = FolderPicker.Pick(Handle);
                    if (selected == null) return null;
                    root = Path.GetFullPath(selected);
                    return root;
                }
                finally { picking = false; }
            case "openRoot":
                if (quick) throw new IOException("此窗口不支持切换目录。");
                if (string.IsNullOrWhiteSpace(q.path)) throw new IOException("目录路径无效。");
                string targetRoot = Path.GetFullPath(q.path);
                if (!Directory.Exists(targetRoot)) throw new IOException("该目录不存在或已被移动。");
                RejectReparseAncestors(targetRoot);
                root = targetRoot;
                return root;
            case "dirty":
                dirty = q.value == "1";
                return null;
            case "settings":
                preferences.Save(q.provider, q.url, q.model, q.key, q.prompt);
                return preferences.Describe();
            case "cancel":
                if (send != null) send.Cancel();
                return null;
        }

        string path = Safe(q.path);
        switch (q.op)
        {
            case "list":
                return await Task.Run(() => Entry.List(path).Select(x => new
                {
                    name = x.Name,
                    path = x.Path,
                    dir = x.Folder,
                    link = x.Link,
                    size = x.Size,
                    modified = x.Modified
                }).ToArray());
            case "notes":
                if (q.paths == null || q.paths.Length > 120) throw new IOException("备注读取数量超限。");
                var paths = q.paths.Select(p => Path.GetFullPath(p)).ToArray();
                return await Task.Run(() =>
                {
                    var files = notes.FileNotes();
                    var result = new Dictionary<string, string>();
                    foreach (var p in paths)
                    {
                        try { result[p] = Read(Safe(p), files); }
                        catch (IOException) { result[p] = null; }
                        catch (UnauthorizedAccessException) { result[p] = null; }
                        catch (DecoderFallbackException) { result[p] = null; }
                    }
                    return result;
                });
            case "save":
                if (saving) throw new IOException("正在保存，请稍候。");
                bool dir = Directory.Exists(path);
                string value = dir ? NoteStore.OneLine(q.value) : (q.value ?? "").Trim();
                if (value.Length > (dir ? 200 : 2000)) throw new IOException("备注超出长度限制。");
                saving = true;
                try
                {
                    await Task.Run(() => SharedWrites.WithLock(() =>
                    {
                        Safe(path);
                        if (dir) NoteStore.SaveFolderNote(path, value, q.original);
                        else
                        {
                            if (Read(path, notes.FileNotes()) != q.original)
                                throw new IOException("备注已更改，请刷新后重试。");
                            notes.SaveFileNote(path, value);
                        }
                        return true;
                    }));
                    if (quick) dirty = false;
                    return value;
                }
                finally { saving = false; }
            case "locate":
                System.Diagnostics.Process.Start("explorer.exe", (Directory.Exists(path) ? "" : "/select,") + "\"" + path + "\"");
                return null;
            case "commentColumn":
                if (!Directory.Exists(path)) throw new IOException("请选择一个文件夹。");
                if (quick)
                {
                    // The selected folder's own comment is shown in its parent.
                    var parent = Directory.GetParent(path);
                    if (parent == null || (q.value != "Check" && q.value != "Enable" && q.value != "Disable")) return null;
                    path = parent.FullName;
                }
                ExplorerColumns.Action action;
                if (!Enum.TryParse(q.value, out action) || !Enum.IsDefined(typeof(ExplorerColumns.Action), action))
                    throw new IOException("不支持的备注列操作。");
                return await ExplorerColumns.Comments(path, action);
            case "suggest":
                if (send != null) throw new IOException("正在生成另一条备注。");
                var ai = preferences.Current();
                send = new CancellationTokenSource();
                try
                {
                    var evidence = await Task.Run(() => Summary.Evidence(path, notes.FileNotes()));
                    send.Token.ThrowIfCancellationRequested();
                    return await Summary.Generate(ai, evidence, send.Token);
                }
                finally
                {
                    send.Dispose();
                    send = null;
                }
        }
        throw new IOException("不支持此操作。");
    }
}
