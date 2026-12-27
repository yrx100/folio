# Folio

Folio 是一个 Windows 本地目录备注工作台。打开本地文件夹后，可在三栏桌面界面中浏览目录树、切换列表与卡片视图、搜索与排序项目，并在右侧详情栏为文件或子文件夹撰写备注。

![Folio 工作区](docs/workspace.png)

## 特性亮点

- **外观** 默认使用白色画布和曜石黑按钮。深色模式使用浅色按钮，也可以跟随 Windows 系统。支持切换强调色和列表密度。
- **三栏桌面布局与多视图**：左侧可折叠目录树与工作区切换、中部支持虚拟化列表视图与分组卡片视图、右侧独立备注详情栏（窄窗自动转为抽屉浮层）。
- **无打断备注流**：当前目录备注可在顶部条内直接点击编辑；列表/卡片选中项目即可在详情栏编写，也支持行内快捷编辑与键盘导航（`↑`/`↓`、`Enter`、`Ctrl+S`、`Ctrl+F`、`Ctrl+I`、`Ctrl+\`）。
- **AI 拟稿** 在「设置 → 模型设置」中配置 DeepSeek 或 OpenAI Chat Completions 兼容接口。内置提示词只描述主要用途，建议 8 至 16 字。可自定义并保存，点击「还原内置提示词」立即恢复默认值。
- **批量操作** 在列表或卡片中勾选项目，表头复选框或 Ctrl+A 可全选当前筛选结果中可编辑的项目。批量生成时可停止、重试和逐条修改，确认后才写入。清空前会列出将受影响的备注，批量操作不支持撤销。其他窗口已更改的备注会保留并报告冲突。
- **Windows 原生集成** 文件夹备注保存在该目录的 `desktop.ini` 中。请在父目录的详细信息视图查看该文件夹的「备注」列。Folio 发现当前视图未开启备注列时会询问，未打开资源管理器时可选择打开并开启。普通文件备注仅保存在本机 `%LOCALAPPDATA%\ProjectNotesLite\file-notes.json` 中，原文件内容不变。

使用 AI 时会向所选模型发送文件名、目录结构、已有备注和部分可读文件或 README 的摘录。批量生成会逐项请求，可能产生模型服务费用。

## 安装

从 [GitHub Releases](https://github.com/yrx100/folio/releases/latest) 下载 `Folio-Setup-*-x64.exe`。适用于 Windows 10 1809 及更新版本的 x64 系统，需要 .NET Framework 4.6.2 或更新版本以及 Microsoft Edge WebView2 Runtime。

Folio 按当前 Windows 用户安装。安装时可选中「在资源管理器中添加 Folio 右键操作」，之后从开始菜单打开 Folio。

在 Windows 11 x64 上，右键文件、文件夹或文件夹内的空白处，选择「Folio · 修改备注」。Windows 10 使用经典右键菜单。若 Windows 11 只在「显示更多选项」中显示命令，请进入「设置 → 资源管理器 → 修复一级菜单」。

本地测试包的扩展未签名，Windows 会要求管理员授权。拒绝授权时保留经典菜单。静默安装不会弹出授权窗口，注册子进程退出码 2 表示只启用了经典菜单。正式分发需使用可信证书签名，详见 [Microsoft 的 MSIX 说明](https://learn.microsoft.com/windows/msix/package/unsigned-package)。

## 项目结构

```text
├── host/                 # C# WinForms + WebView2 桌面宿主、存储与资源管理器集成
├── explorer/             # Windows 11 右键命令与 MSIX 注册
├── src/
│   ├── components/
│   │   ├── ui/           # 可复用基础交互组件（Button、SegmentedControl、SpringSwitch、ConfirmButton、CopyButton、ToastBar）
│   │   └── ...           # 业务视图（侧栏、主工作区、列表/卡片、详情栏、设置、快捷编辑）
│   ├── lib/utils.ts      # cn() 类名合并与弹簧动效曲线配置（兼容 shadcn / Watermelon / BoardUI 范式）
│   ├── styles/app.css    # Tailwind CSS v4 + @theme 语义色彩与主题令牌
│   ├── utils/            # 路径解析、偏好持久化与 Driver.js 引导
│   ├── App.tsx           # 工作区主控状态
│   └── main.tsx          # 前端入口（集成 MotionConfig reducedMotion）
├── components.json       # 社区组件库（Watermelon UI / BoardUI / shadcn）注册表配置
├── tsconfig.json         # @/* 路径别名配置
├── installer/            # Inno Setup 安装脚本
├── build.ps1             # 一键编译 Tailwind CSS v4、前端与 bin/Folio.exe
└── package.ps1           # 生成安装包及 SHA-256 校验文件
```

## 本地构建

在 Windows x64 上安装 Node.js 24（或 22+）、带有 C++ x64 工具及 Windows SDK 的 Visual Studio Build Tools，以及 Inno Setup 6。然后运行：

```powershell
./build.ps1    # 构建 bin/Folio.exe
./package.ps1  # 构建 dist/Folio-Setup-*-x64.exe 及 SHA-256 校验文件
```

默认生成供本地测试的未签名 MSIX。分发时可通过 `./package.ps1 -ExplorerSigningThumbprint <指纹>` 使用当前用户证书存储中的代码签名证书。

## 回归验证

在 Windows x64 上安装依赖并构建后运行以下命令。界面测试使用本机 Edge 和模拟宿主。宿主测试使用临时目录和本地 HTTP 服务，无需真实模型密钥。扩展测试直接加载 DLL，检查文件、文件夹和空白处的命令，不会更改系统注册状态。

```powershell
npm run typecheck
npm run test:ui
./tests/host.ps1
./tests/explorer.ps1   # 可用 -Directory 指定安装目录
```

实机验收时，保持资源管理器的父目录窗口打开并显示「备注」列。分别通过详情栏和右键快捷编辑连续保存不同值，再清空并重写。每次确认资源管理器中直接显示最新结果，无需 F5。仅检查 `desktop.ini` 或 `System.Comment` 的返回值无法验证已经打开的窗口是否刷新。

要检查已注册的一级菜单能否启动编辑器，可给 `./tests/explorer.ps1` 传入 `-Directory` 安装目录和 `-LaunchTarget` 测试文件或文件夹路径。此选项会调用已注册的命令并打开快捷编辑窗口，不会自动保存。

在 Windows 11 上还需实测右键菜单。检查文件、文件夹和目录空白处是否直接显示「Folio · 修改备注」，点击后核对编辑窗口中的目标路径。扩展 DLL 测试通过不代表 Windows 已经授权并注册扩展。

上手引导使用 [Driver.js](https://driverjs.com/)，图标使用 [Phosphor Icons](https://phosphoricons.com/)。
