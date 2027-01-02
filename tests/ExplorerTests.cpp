// SPDX-License-Identifier: MPL-2.0
#include <windows.h>
#include <shlobj.h>
#include <wrl.h>
#include <iostream>
#include <string>

using Microsoft::WRL::ComPtr;

// Exercise the shipped DLL without registering anything or changing Explorer.
// Package activation and visibility in a live context menu are separate checks.
static void Verify(bool ok, const char* test)
{
    if (!ok) throw test;
}

static void VerifyIcon(IExplorerCommand* command, PCWSTR folder)
{
    PWSTR icon = nullptr;
    Verify(SUCCEEDED(command->GetIcon(nullptr, &icon)) && icon &&
        std::wstring(icon) == L"\"" + std::wstring(folder) + L"\\Folio.exe\",0", "icon path");
    CoTaskMemFree(icon);
}

static ComPtr<IShellItemArray> Selection(PCWSTR path)
{
    ComPtr<IShellItem> item;
    Verify(SUCCEEDED(SHCreateItemFromParsingName(path, nullptr, IID_PPV_ARGS(&item))), "shell item");
    ComPtr<IShellItemArray> selection;
    Verify(SUCCEEDED(SHCreateShellItemArrayFromShellItem(item.Get(), IID_PPV_ARGS(&selection))), "selection");
    return selection;
}

static void Run(HMODULE module, PCWSTR folder, PCWSTR file, PCWSTR launchTarget)
{
    using GetClass = HRESULT(WINAPI*)(REFCLSID, REFIID, void**);
    auto getClass = reinterpret_cast<GetClass>(GetProcAddress(module, "DllGetClassObject"));
    Verify(getClass != nullptr, "DllGetClassObject");
    for (bool background : {false, true})
    {
        CLSID clsid;
        Verify(SUCCEEDED(CLSIDFromString(background ? L"{5B1353E6-E03B-4882-99CC-6172B73E5809}" :
            L"{892DF734-70CE-40A3-974F-2372EBA575E3}", &clsid)), "parse CLSID");
        ComPtr<IClassFactory> factory;
        Verify(SUCCEEDED(getClass(clsid, IID_PPV_ARGS(&factory))), "class factory");
        ComPtr<IExplorerCommand> command;
        Verify(SUCCEEDED(factory->CreateInstance(nullptr, IID_PPV_ARGS(&command))), "IExplorerCommand");
        ComPtr<IObjectWithSite> commandSite;
        Verify(SUCCEEDED(command.As(&commandSite)), "IObjectWithSite");
        Verify(SUCCEEDED(commandSite->SetSite(factory.Get())), "attach site");
        ComPtr<IClassFactory> returnedSite;
        Verify(SUCCEEDED(commandSite->GetSite(IID_PPV_ARGS(&returnedSite))) &&
            returnedSite.Get() == factory.Get(), "retrieve site");
        Verify(SUCCEEDED(commandSite->SetSite(nullptr)), "detach site");
        returnedSite.Reset();
        Verify(FAILED(commandSite->GetSite(IID_PPV_ARGS(&returnedSite))) && !returnedSite, "no site after detach");
        GUID name;
        Verify(SUCCEEDED(command->GetCanonicalName(&name)) && name == clsid, "command id");
        PWSTR title = nullptr;
        Verify(SUCCEEDED(command->GetTitle(nullptr, &title)) && title &&
            wcscmp(title, background ? L"Folio · 修改当前文件夹备注" : L"Folio · 修改备注") == 0, "title");
        CoTaskMemFree(title);
        VerifyIcon(command.Get(), folder);
        EXPCMDSTATE state = ECS_HIDDEN;
        auto pending = command->GetState(nullptr, FALSE, &state);
        Verify(background ? pending == S_OK && state == ECS_ENABLED : pending == E_PENDING, "early state");
        for (auto path : {folder, file})
        {
            auto selection = Selection(path);
            for (BOOL slow : {FALSE, TRUE})
            {
                state = ECS_HIDDEN;
                auto expected = background && slow && path == file ? ECS_HIDDEN : ECS_ENABLED;
                Verify(command->GetState(selection.Get(), slow, &state) == S_OK && state == expected, "state");
            }
        }
        if (launchTarget && !background)
        {
            // Opt-in integration test against the registered COM server. A command
            // can have the right title and state yet fail only during Invoke.
            ComPtr<IExplorerCommand> registered;
            Verify(SUCCEEDED(CoCreateInstance(clsid, nullptr, CLSCTX_LOCAL_SERVER, IID_PPV_ARGS(&registered))),
                "registered Explorer command");
            VerifyIcon(registered.Get(), folder);
            auto selection = Selection(launchTarget);
            const auto hr = registered->Invoke(selection.Get(), nullptr);
            if (FAILED(hr)) std::cerr << "Invoke returned 0x" << std::hex << static_cast<DWORD>(hr) << '\n';
            Verify(hr == S_OK, "launch editor through Explorer");
            std::cout << "PASS: registered command accepted the edit request. Inspect the editor target.\n";
        }
    }
}

int wmain(int argc, wchar_t** argv)
{
    if ((argc != 2 && argc != 3) || FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 1;
    std::wstring folder(argv[1]);
    auto module = LoadLibraryW((folder + L"\\FolioExplorer.dll").c_str());
    int result = 0;
    try
    {
        Verify(module != nullptr, "load extension");
        Run(module, folder.c_str(), (folder + L"\\Folio.exe").c_str(), argc == 3 ? argv[2] : nullptr);
        std::cout << "PASS: Explorer DLL, class factories, site lifecycle, titles, icons, selection and background states\n";
    }
    catch (const char* test) { std::cerr << "FAIL: " << test << '\n'; result = 1; }
    if (module) FreeLibrary(module);
    CoUninitialize();
    return result;
}
