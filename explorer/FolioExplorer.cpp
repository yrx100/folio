// SPDX-License-Identifier: MPL-2.0
#include <windows.h>
#include <exdisp.h>
#include <shldisp.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <wrl.h>
#include <wrl/module.h>
#include <memory>
#include <string>

using namespace Microsoft::WRL;

extern "C" IMAGE_DOS_HEADER __ImageBase;

namespace
{
    using ShellString = std::unique_ptr<wchar_t, decltype(&CoTaskMemFree)>;

    HRESULT FolioPath(std::wstring& path)
    {
        wchar_t modulePath[32768];
        auto module = reinterpret_cast<HMODULE>(&__ImageBase);
        const DWORD count = GetModuleFileNameW(module, modulePath, ARRAYSIZE(modulePath));
        if (count == 0 || count == ARRAYSIZE(modulePath))
            return HRESULT_FROM_WIN32(GetLastError());

        path.assign(modulePath, count);
        path.resize(path.find_last_of(L'\\') + 1);
        path += L"Folio.exe";
        return S_OK;
    }

    HRESULT SelectedItem(IShellItemArray* selection, IShellItem** item)
    {
        DWORD count = 0;
        if (!selection || FAILED(selection->GetCount(&count)) || count != 1)
            return E_INVALIDARG;
        return selection->GetItemAt(0, item);
    }

    HRESULT BackgroundItem(IUnknown* site, IShellItem** item)
    {
        if (!site) return E_INVALIDARG;

        ComPtr<IFolderView> folder;
        HRESULT hr = IUnknown_QueryService(site, SID_SFolderView, IID_PPV_ARGS(&folder));
        if (FAILED(hr))
        {
            ComPtr<IShellBrowser> browser;
            hr = IUnknown_QueryService(site, SID_STopLevelBrowser, IID_PPV_ARGS(&browser));
            if (FAILED(hr)) return hr;

            ComPtr<IShellView> view;
            hr = browser->QueryActiveShellView(&view);
            if (FAILED(hr)) return hr;
            hr = view.As(&folder);
        }
        if (FAILED(hr)) return hr;

        ComPtr<IPersistFolder2> location;
        hr = folder->GetFolder(IID_PPV_ARGS(&location));
        if (FAILED(hr)) return hr;

        PIDLIST_ABSOLUTE folderId = nullptr;
        hr = location->GetCurFolder(&folderId);
        if (SUCCEEDED(hr)) hr = SHCreateItemFromIDList(folderId, IID_PPV_ARGS(item));
        CoTaskMemFree(folderId);
        return hr;
    }

    HRESULT GetExplorerShell(IShellDispatch2** shell)
    {
        // Use Explorer's desktop automation object, not the copy of Shell.Application
        // created inside the packaged COM surrogate. A direct child can inherit the
        // extension's package identity and fail to exit after closing its WebView.
        ComPtr<IShellWindows> windows;
        HRESULT hr = CoCreateInstance(CLSID_ShellWindows, nullptr, CLSCTX_LOCAL_SERVER, IID_PPV_ARGS(&windows));
        if (FAILED(hr)) return hr;
        VARIANT empty = {};
        long hwnd = 0;
        ComPtr<IDispatch> desktop;
        hr = windows->FindWindowSW(&empty, &empty, SWC_DESKTOP, &hwnd, SWFO_NEEDDISPATCH, &desktop);
        if (FAILED(hr)) return hr;
        if (!desktop) return E_FAIL;
        ComPtr<IShellBrowser> browser;
        hr = IUnknown_QueryService(desktop.Get(), SID_STopLevelBrowser, IID_PPV_ARGS(&browser));
        if (FAILED(hr)) return hr;
        ComPtr<IShellView> view;
        hr = browser->QueryActiveShellView(&view);
        if (FAILED(hr)) return hr;
        // The desktop view accepts IID_IDispatch for SVGIO_BACKGROUND. Request
        // IShellFolderViewDual from that automation object, not from the view.
        ComPtr<IDispatch> background;
        hr = view->GetItemObject(SVGIO_BACKGROUND, IID_PPV_ARGS(&background));
        if (FAILED(hr)) return hr;
        ComPtr<IShellFolderViewDual> folder;
        hr = background.As(&folder);
        if (FAILED(hr)) return hr;
        ComPtr<IDispatch> application;
        hr = folder->get_Application(&application);
        if (FAILED(hr)) return hr;
        return application ? application->QueryInterface(IID_PPV_ARGS(shell)) : E_FAIL;
    }

    HRESULT LaunchEditor(PCWSTR target, bool background)
    {
        std::wstring executable;
        HRESULT hr = FolioPath(executable);
        if (FAILED(hr)) return hr;

        std::wstring command = background ? L"--edit-current \"" : L"--edit \"";
        command += target;
        // Backslashes immediately before the closing quote are escaped, including for drive roots.
        for (size_t length = wcslen(target); length && target[length - 1] == L'\\'; --length)
            command += L'\\';
        command += L'"';

        ComPtr<IShellDispatch2> shell;
        hr = GetExplorerShell(&shell);
        if (FAILED(hr)) return hr;
        using String = std::unique_ptr<OLECHAR, decltype(&SysFreeString)>;
        const String file(SysAllocString(executable.c_str()), SysFreeString);
        const String params(SysAllocString(command.c_str()), SysFreeString);
        if (!file || !params) return E_OUTOFMEMORY;
        VARIANT args = {}, empty = {}, show = {};
        args.vt = VT_BSTR;
        args.bstrVal = params.get();
        show.vt = VT_I4;
        show.lVal = SW_SHOWNORMAL;
        // Forward the caller's foreground privilege across the COM boundary
        // when Explorer supplies it. Windows may decline a background launch.
        CoAllowSetForegroundWindow(shell.Get(), nullptr);
        return shell->ShellExecute(file.get(), args, empty, empty, show);
    }

    template<class Command, bool Background>
    class EditNote : public RuntimeClass<RuntimeClassFlags<ClassicCom>, IExplorerCommand, IObjectWithSite>
    {
        ComPtr<IUnknown> site;

        HRESULT Target(IShellItemArray* selection, PWSTR* path)
        {
            ComPtr<IShellItem> item;
            HRESULT hr;
            if constexpr (Background)
            {
                // Prefer the actual view over any stale selection Explorer supplied.
                hr = BackgroundItem(site.Get(), &item);
                if (FAILED(hr)) hr = SelectedItem(selection, &item);
                SFGAOF attributes = 0;
                if (SUCCEEDED(hr) && (FAILED(item->GetAttributes(SFGAO_FOLDER, &attributes)) ||
                    !(attributes & SFGAO_FOLDER))) return E_INVALIDARG;
            }
            else hr = SelectedItem(selection, &item);
            return FAILED(hr) ? hr : item->GetDisplayName(SIGDN_FILESYSPATH, path);
        }

    public:
        IFACEMETHODIMP GetTitle(IShellItemArray*, PWSTR* title) noexcept override
        {
            return SHStrDupW(Background ? L"Folio · 修改当前文件夹备注" : L"Folio · 修改备注", title);
        }

        IFACEMETHODIMP GetIcon(IShellItemArray*, PWSTR* icon) noexcept override
        {
            try
            {
                std::wstring path;
                const HRESULT hr = FolioPath(path);
                if (FAILED(hr)) return hr;
                return SHStrDupW((L"\"" + path + L"\",0").c_str(), icon);
            }
            catch (const std::bad_alloc&)
            {
                return E_OUTOFMEMORY;
            }
        }

        IFACEMETHODIMP GetToolTip(IShellItemArray*, PWSTR* text) noexcept override
        {
            *text = nullptr;
            return E_NOTIMPL;
        }

        IFACEMETHODIMP GetCanonicalName(GUID* name) noexcept override
        {
            *name = __uuidof(Command);
            return S_OK;
        }

        IFACEMETHODIMP GetState(IShellItemArray* selection, BOOL allowSlow, EXPCMDSTATE* state) noexcept override
        {
            // Explorer can query the lightweight state before it supplies the
            // folder site. Resolving the path here can hide a valid verb.
            if (!allowSlow)
            {
                DWORD count = 0;
                if (Background || (selection && SUCCEEDED(selection->GetCount(&count)) && count == 1))
                {
                    *state = ECS_ENABLED;
                    return S_OK;
                }
                *state = ECS_HIDDEN;
                return selection ? S_OK : E_PENDING;
            }
            PWSTR rawPath = nullptr;
            const HRESULT hr = Target(selection, &rawPath);
            const ShellString path(rawPath, CoTaskMemFree);
            *state = SUCCEEDED(hr) ? ECS_ENABLED : ECS_HIDDEN;
            return S_OK;
        }

        IFACEMETHODIMP Invoke(IShellItemArray* selection, IBindCtx*) noexcept override
        {
            PWSTR rawPath = nullptr;
            const HRESULT hr = Target(selection, &rawPath);
            const ShellString path(rawPath, CoTaskMemFree);
            if (FAILED(hr)) return hr;
            try
            {
                return LaunchEditor(path.get(), Background);
            }
            catch (const std::bad_alloc&)
            {
                return E_OUTOFMEMORY;
            }
        }

        IFACEMETHODIMP GetFlags(EXPCMDFLAGS* flags) noexcept override
        {
            *flags = ECF_DEFAULT;
            return S_OK;
        }

        IFACEMETHODIMP EnumSubCommands(IEnumExplorerCommand** commands) noexcept override
        {
            *commands = nullptr;
            return E_NOTIMPL;
        }

        IFACEMETHODIMP SetSite(IUnknown* newSite) noexcept override
        {
            site = newSite;
            return S_OK;
        }

        IFACEMETHODIMP GetSite(REFIID iid, void** siteInterface) noexcept override
        {
            *siteInterface = nullptr;
            return site ? site.CopyTo(iid, siteInterface) : E_FAIL;
        }
    };
}

class __declspec(uuid("892DF734-70CE-40A3-974F-2372EBA575E3")) EditSelection
    : public EditNote<EditSelection, false> {};
class __declspec(uuid("5B1353E6-E03B-4882-99CC-6172B73E5809")) EditBackground
    : public EditNote<EditBackground, true> {};

CoCreatableClass(EditSelection)
CoCreatableClass(EditBackground)

STDAPI DllGetClassObject(REFCLSID id, REFIID iid, void** object)
{
    return Module<InProc>::GetModule().GetClassObject(id, iid, object);
}

STDAPI DllCanUnloadNow()
{
    return Module<InProc>::GetModule().Terminate() ? S_OK : S_FALSE;
}
