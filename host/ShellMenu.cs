// SPDX-License-Identifier: MPL-2.0
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using System.Threading;
using Microsoft.Win32;

internal static class ShellMenu
{
    const string Background = @"%V\.";
    static readonly Dictionary<string, string> Paths = new Dictionary<string, string>
    {
        { @"Software\Classes\*\shell\ProjectNotesLite.Edit", "%1" },
        { @"Software\Classes\Directory\shell\ProjectNotesLite.Edit", @"%1\." },
        { @"Software\Classes\Directory\Background\shell\ProjectNotesLite.Edit", Background },
    };

    static string Command(string executable, string target, bool legacy = false)
    {
        string verb = target == Background && !legacy ? "--edit-current" : "--edit";
        return "\"" + executable + "\" " + verb + " \"" + target + "\"";
    }

    static bool Owns(string path, string target, string executable, bool includeLegacy = false)
    {
        using (var key = Registry.CurrentUser.OpenSubKey(path + @"\command"))
        {
            var command = key == null ? null : key.GetValue("") as string;
            return string.Equals(command, Command(executable, target), StringComparison.OrdinalIgnoreCase) ||
                (includeLegacy && (string.Equals(command, Command(executable, "%1"), StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(command, Command(executable, target, true), StringComparison.OrdinalIgnoreCase)));
        }
    }

    static void SetClassic(bool enabled, string executable)
    {
        foreach (var entry in Paths)
        {
            if (enabled)
            {
                using (var key = Registry.CurrentUser.CreateSubKey(entry.Key))
                {
                    string label = entry.Value == Background ? "Folio · 修改当前文件夹备注" : "Folio · 修改备注";
                    key.SetValue("", label);
                    key.SetValue("MUIVerb", label);
                    key.SetValue("Icon", "\"" + executable + "\",0");
                    key.SetValue("MultiSelectModel", "Single");
                    using (var command = key.CreateSubKey("command"))
                        command.SetValue("", Command(executable, entry.Value));
                }
            }
            else if (Owns(entry.Key, entry.Value, executable, true))
                Registry.CurrentUser.DeleteSubKeyTree(entry.Key, false);
        }
    }

    static bool SupportsModernMenu()
    {
        if (Environment.OSVersion.Version.Build < 22000) return false;
        ushort processMachine, nativeMachine;
        return IsWow64Process2(GetCurrentProcess(), out processMachine, out nativeMachine) &&
            nativeMachine == 0x8664; // IMAGE_FILE_MACHINE_AMD64
    }

    static bool ManagePackage(string action, string executable, bool verifyInParent = false)
    {
        string script;
        using (var reader = new StreamReader(Start.Resource("ManagePackage.ps1")))
            script = reader.ReadToEnd();

        var command = new ProcessStartInfo
        {
            FileName = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"),
            Arguments = "-NoLogo -NoProfile -NonInteractive -EncodedCommand " +
                Convert.ToBase64String(Encoding.Unicode.GetBytes(script)),
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        command.EnvironmentVariables["FOLIO_MENU_ACTION"] = action;
        command.EnvironmentVariables["FOLIO_MENU_DIRECTORY"] = Path.GetDirectoryName(executable);
        command.EnvironmentVariables["FOLIO_MENU_VERIFY_IN_PARENT"] = verifyInParent ? "1" : "0";
        using (var process = Process.Start(command))
        {
            var output = process.StandardOutput.ReadToEndAsync();
            var error = process.StandardError.ReadToEndAsync();
            if (!process.WaitForExit(60000))
            {
                try { process.Kill(); }
                catch (InvalidOperationException) { /* The process exited after the wait. */ }
                throw new IOException("等待资源管理器扩展注册超时。");
            }
            if (process.ExitCode != 0)
            {
                Debug.WriteLine(error.Result);
                throw new IOException("无法更新一级菜单，请检查安装文件和系统权限。");
            }
            string result = output.Result.Trim();
            if (result == "elevation") throw new Win32Exception(740);
            return result == "modern";
        }
    }

    static bool ModernAvailable(string action, string executable)
    {
        try { return ManagePackage(action, executable); }
        catch (IOException ex) { Debug.WriteLine(ex); }
        catch (Win32Exception ex) { Debug.WriteLine(ex); }
        return false;
    }

    internal static string Status(string executable)
    {
        if (SupportsModernMenu() && ModernAvailable("status", executable)) return "modern";
        return Paths.All(entry => Owns(entry.Key, entry.Value, executable, true)) ? "classic" : "off";
    }

    // Only register the packaged commands in the elevated child. The parent
    // owns the mutex, HKCU classic verbs and post-install verification.
    internal static bool ElevatedInstall(string executable, string sid, bool repair)
    {
        var user = WindowsIdentity.GetCurrent();
        if (user.User.Value != sid || !new WindowsPrincipal(user).IsInRole(WindowsBuiltInRole.Administrator))
            return false;
        return ManagePackage(repair ? "repair" : "register", executable, true);
    }

    static bool Register(string executable, bool repair, bool interactive)
    {
        try { return ManagePackage(repair ? "repair" : "register", executable); }
        catch (Win32Exception error)
        {
            if (error.NativeErrorCode != 740) throw;
            if (!interactive) return false;
        }
        var options = new ProcessStartInfo {
            FileName = executable, UseShellExecute = true, Verb = "runas",
            Arguments = (repair ? "--repair-extension " : "--install-extension ") + WindowsIdentity.GetCurrent().User.Value
        };
        int exitCode;
        try
        {
            using (var helper = Process.Start(options))
            {
                if (!helper.WaitForExit(65000)) throw new IOException("等待一级菜单注册超时，请重新检查菜单状态。");
                exitCode = helper.ExitCode;
            }
        }
        catch (Win32Exception error)
        {
            if (error.NativeErrorCode != 1223) throw;
            throw new IOException("未授权注册一级菜单。仍可通过「显示更多选项」修改备注。");
        }
        // The current user's Explorer is the consumer. A package can be fully
        // registered there before the elevated helper can activate its verbs.
        if (ManagePackage("status", executable)) return true;
        if (exitCode != 0) throw new IOException("一级菜单注册失败，请使用当前用户的管理员权限或安装已签名版本。");
        return false;
    }

    internal static string Set(bool enabled, string executable, bool repair = false, bool interactive = true)
    {
        using (var mutex = new Mutex(false, @"Local\Folio.ExplorerMenu"))
        {
            try
            {
                if (!mutex.WaitOne(60000)) throw new IOException("另一个 Folio 进程正在更新右键菜单，请重试。");
            }
            catch (AbandonedMutexException) { /* The previous process exited while updating the menu. */ }
            try
            {
                bool supported = SupportsModernMenu();
                SetClassic(enabled, executable);
                if (!enabled)
                {
                    if (supported) ManagePackage("remove", executable);
                    return "off";
                }

                if (!supported) return "classic";
                if (!File.Exists(Path.Combine(Path.GetDirectoryName(executable), "FolioExplorer.msix")))
                    throw new IOException("缺少一级菜单扩展，请使用完整的 Folio 安装包。");
                if (Register(executable, repair, interactive)) return "modern";
                if (interactive) throw new IOException("未能加载一级菜单，请在设置中重试。");
                return "classic";
            }
            finally
            {
                SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero); // SHCNE_ASSOCCHANGED
                mutex.ReleaseMutex();
            }
        }
    }

    [DllImport("kernel32.dll")]
    static extern IntPtr GetCurrentProcess();

    [DllImport("kernel32.dll")]
    static extern bool IsWow64Process2(IntPtr process, out ushort processMachine, out ushort nativeMachine);

    [DllImport("shell32.dll")]
    static extern void SHChangeNotify(int eventId, uint flags, IntPtr first, IntPtr second);
}
