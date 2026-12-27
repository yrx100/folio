# Folio

给 Windows 文件和文件夹写一句备注。记不清文件名时，在当前目录搜备注也能找到。

![欢迎使用 Folio](docs/welcome.png)

## 第一次打开

首次从开始菜单或应用图标打开 Folio 时，纸飞机会从山谷文件夹旁飞过。点击「开始使用」或按 `Enter` 进入首页，[快速上手](docs/guide.png)会自动弹出，带你了解打开文件夹、体验示例、调整设置和使用右键菜单。指引只自动显示一次，关闭后或下次启动时都不会重复弹出。按 `Esc` 可跳过欢迎页和指引。Windows 开启减少动态效果时，首屏直接显示静态画面。

- **打开自己的目录**　按 `Ctrl+O` 选择文件夹。首页最多保留六个[最近打开的位置](docs/recent.png)，移除记录不会删除本地文件。
- **先体验示例**　进入「山野手记」试写、搜索、筛选、批量处理和撤销 AI 备注。示例备注只保存在当前窗口的内存中，退出示例后重置。示例拟稿使用预设文案，不会请求模型。
- **再次观看**　点击首页的「欢迎页」，或打开「设置 → 使用帮助 → 重播欢迎动画」。正常启动完成一次引导后，后续直接进入首页。从资源管理器快捷编辑或指定目录启动时，始终直达目标。
- **探索功能**　随时在首页或工作区按 `F1` 查看当前页面的操作指引。点击明暗切换按钮可在[日间山谷](docs/home.png)和[夜间星空](docs/night.png)之间切换。

## 整理备注

![文件列表与备注详情](docs/workspace.png)

点击顶部的目录备注，可以直接填写当前文件夹的用途。双击文件夹进入下一级。单击项目可在详情栏查看路径、类型和备注。收起详情栏后，单击列表的备注列即可行内编辑。

- **查找**　搜索当前目录下的名称或备注，在「全部」「已备注」「待补充」之间切换，按名称、修改时间或待补充优先排序。
- **浏览**　切换[分组卡片](docs/cards.png)和列表。大目录只渲染可见区域及附近的项目。
- **调整工作区**　按 `Ctrl+\` 切换左侧目录树，按 `Ctrl+I` 切换右侧详情栏。两栏会从各自一侧滑入或滑出，重新展开时保留滚动位置。窗口较窄时，侧栏会浮在列表上方，点击遮罩或按 `Esc` 可收起。在 Windows 中关闭动画后，两栏会立即切换。
- **外观**　默认跟随 Windows 明暗设置，使用澄蓝强调色。[外观偏好](docs/appearance.png)提供三种主题模式、六种强调色和两档列表密度。
- **AI 拟稿**　在「设置 → 模型设置」中配置 DeepSeek 或 OpenAI Chat Completions 兼容接口。内置提示词建议用 8 至 16 字描述主要用途。可以修改并保存提示词，点击「还原内置提示词」会立即恢复并保存默认值。生成后可先修改[候选备注](docs/draft.png)，再确认写入。
- **批量操作**　勾选多项，或使用表头复选框全选当前筛选结果中的可编辑项。批量拟稿支持停止、重试和逐条审阅。清空前会列出受影响的备注。批量操作无法撤销，其他窗口已修改的备注会保留并报告冲突。

### 备注保存在哪里

文件夹备注写入该目录的 `desktop.ini`。在父目录的详细信息视图中查看「备注」列。Folio 发现视图未开启备注列时会询问，未打开资源管理器时可以选择打开并开启。勾选「本次使用不再自动询问」后，仍能手动切换备注列。

普通文件备注仅保存在本机 `%LOCALAPPDATA%\ProjectNotesLite\file-notes.json` 中，原文件内容不变。

使用真实 AI 服务时，会向所选模型发送文件名、目录结构、已有备注和部分可读文件或 README 的摘录。批量生成会逐项请求，可能产生模型服务费用。

### 常用快捷键

| 快捷键 | 操作 |
| --- | --- |
| `Ctrl+O` / `Ctrl+F` | 选择文件夹 / 搜索当前目录 |
| `↑` `↓` / `Enter` | 选择项目 / 进入目录或编辑文件备注 |
| `Alt+↑` / `F5` | 返回上一级 / 刷新目录 |
| `Ctrl+S` | 保存正在编辑的备注 |
| `Ctrl+Enter` | 在详情栏或[快捷编辑窗口](docs/quick.png)中保存 |
| `Ctrl+A` | 在文本框外全选当前可编辑项目 |
| `Ctrl+\` / `Ctrl+I` | 展开或收起目录树 / 详情栏 |
| `Ctrl+,` / `F1` | 打开设置 / 快速上手 |

## 安装

从 [GitHub Releases](https://github.com/yrx100/folio/releases/latest) 下载 `Folio-Setup-*-x64.exe`。适用于 Windows 10 1809 及更新版本的 x64 系统，需要 .NET Framework 4.6.2 或更新版本以及 Microsoft Edge WebView2 Runtime。

Folio 按当前 Windows 用户安装。安装时可选中「在资源管理器中添加 Folio 右键操作」，之后从开始菜单打开 Folio。

在 Windows 11 x64 上，右键文件、文件夹或文件夹内的空白处，选择「Folio · 修改备注」。Windows 10 使用经典右键菜单。若 Windows 11 只在「显示更多选项」中显示命令，请进入「设置 → 资源管理器 → 修复一级菜单」。

本地测试包的扩展未签名，Windows 会要求管理员授权。拒绝授权时保留经典菜单。静默安装不会弹出授权窗口，注册子进程退出码 2 表示只启用了经典菜单。正式分发需使用可信证书签名，详见 [Microsoft 的 MSIX 说明](https://learn.microsoft.com/windows/msix/package/unsigned-package)。

## 项目结构

```text
├── host/                  # C# WinForms、WebView2、备注存储和资源管理器集成
├── explorer/              # Windows 11 右键命令与 MSIX 注册
├── src/
│   ├── assets/            # 本地纸艺插画与 SVG 应用图标
│   ├── components/        # 欢迎、工作区、批量、设置与快捷编辑
│   ├── styles/            # 主题变量、控件与各页面布局
│   ├── utils/             # 偏好、路径、动画和 Driver.js 引导
│   ├── workspace.ts       # 本地目录与内存示例的数据接口
│   ├── App.tsx            # 主窗口状态和快捷键
│   └── main.tsx           # 启动与窗口分流
├── design/                # 插画来源、图标导出和预览脚本
├── installer/             # 中文安装向导与 Windows 图标
├── tests/                 # WebView2、界面、宿主和扩展回归测试
├── build.ps1              # 编译应用与资源管理器扩展
└── package.ps1            # 生成安装包及 SHA-256 校验文件
```

## 本地构建

在 Windows x64 上安装 Node.js 24（或 22+）、带有 C++ x64 工具及 Windows SDK 的 Visual Studio Build Tools，以及 Inno Setup 6。在项目根目录运行以下命令。

```powershell
npm ci
./build.ps1    # 构建 bin/Folio.exe
./package.ps1  # 构建 dist/Folio-Setup-*-x64.exe 及 SHA-256 校验文件
```

默认生成供本地测试的未签名 MSIX。分发时可通过 `./package.ps1 -ExplorerSigningThumbprint <指纹>` 使用当前用户证书存储中的代码签名证书。

## 回归验证

在 Windows x64 上安装依赖并构建后运行以下命令。界面测试使用本机 Edge 和模拟宿主。宿主测试使用临时目录和本地 HTTP 服务，无需真实模型密钥。扩展测试直接加载 DLL，检查文件、文件夹和空白处的命令，不会更改系统注册状态。

```powershell
npm run typecheck
npm run test:ui
./tests/webview.ps1    # 在隔离目录中验证已编译的 bin/Folio.exe
./tests/host.ps1
./tests/explorer.ps1   # 可用 -Directory 指定安装目录
```

实机验收时，保持资源管理器的父目录窗口打开并显示「备注」列。分别通过详情栏和右键快捷编辑连续保存不同值，再清空并重写。每次确认资源管理器中直接显示最新结果，无需 F5。仅检查 `desktop.ini` 或 `System.Comment` 的返回值无法验证已经打开的窗口是否刷新。

要检查已注册的一级菜单能否启动编辑器，可给 `./tests/explorer.ps1` 传入 `-Directory` 安装目录和 `-LaunchTarget` 测试文件或文件夹路径。此选项会调用已注册的命令并打开快捷编辑窗口，不会自动保存。

在 Windows 11 上还需实测右键菜单。检查文件、文件夹和目录空白处是否直接显示「Folio · 修改备注」，点击后核对编辑窗口中的目标路径。扩展 DLL 测试通过不代表 Windows 已经授权并注册扩展。

上手引导使用 [Driver.js](https://driverjs.com/)，图标使用 [Phosphor Icons](https://phosphoricons.com/)。

## 视觉资源

[纸艺插画与图标说明](design/paper-art.md)记录了原始提示词和导出方式。插画随应用一起打包，显示欢迎页无需联网。更新界面后，运行 `npm run previews` 可用本机 Edge 和独立测试资料重建文档截图。`npm run preview:film` 使用 Edge 和 FFmpeg 在 `dist/` 导出短片。
