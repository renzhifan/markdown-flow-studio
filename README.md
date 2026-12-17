# Markdown Flow Studio

本地离线运行的 Markdown + Mermaid 实时预览工具。左侧编辑，右侧即时预览；支持复杂 Mermaid 流程图（判断分支、彩色分组、虚线依赖、多行标签、子图）、代码高亮、图表放大/缩放/平移、导出 SVG / PNG / 独立 HTML、打印或另存为 PDF。

所有依赖库都放在 `vendor/` 目录里，不需要构建、不需要联网、不需要 `npm install`。

## 快速开始

任选一种方式：

| 方式 | 操作 |
| --- | --- |
| macOS 应用（推荐） | 双击 `dist/Markdown Flow Studio.app`，原生窗口直接打开，无需浏览器和本地服务 |
| Chrome 扩展 | 打开 `chrome://extensions` → 开启「开发者模式」→「加载已解压的扩展程序」选择 `chrome-extension/` 目录，点击工具栏图标在新标签页打开工具 |
| 双击启动（浏览器标签页） | 双击 `启动.command`，自动启动本地服务并打开浏览器 |
| 双击启动（独立应用窗口） | 双击 `启动（应用窗口）.command`，以 Chrome 的 `--app` 模式打开无地址栏的独立窗口（观感接近原生应用） |
| 命令行 | `node server.mjs --port 8080 --open`（零依赖 Node 静态服务器） |
| Python 备用 | `python3 -m http.server 8080 --bind 127.0.0.1`，然后访问 `http://127.0.0.1:8080/` |
| 直接打开文件 | 浏览器里直接打开 `index.html`（`file://` 协议同样可用） |

`启动.command` / `启动（应用窗口）.command` 会自动寻找可用的 Node（`PATH` 中的 `node`、`~/.local/opt/node-*/bin/node`、`/opt/homebrew/bin/node`、`/usr/local/bin/node`），找不到时回退到 `python3 -m http.server`。默认端口被占用时会自动顺延到下一个可用端口。

## macOS 应用

`dist/Markdown Flow Studio.app` 是用 Swift + AppKit + WKWebView 封装的原生应用（通用二进制，支持 Apple Silicon 与 Intel Mac，要求 macOS 13 及以上）。应用完全离线运行，所有页面资源打包在 `Contents/Resources/app/` 内，通过自定义协议 `mfs://app/` 加载，不依赖 Node、浏览器或任何本地端口。

- **双击即用**：直接把 `.app` 拖进「应用程序」文件夹即可；`dist/Markdown Flow Studio-macOS.zip` 是便于拷贝/分发的压缩包，解压后同样是这个 `.app`。
- **获取方式**：仓库已附带构建好的 `dist/`（`.app` 与 `.zip`），clone 后即可直接使用；也可以随时运行 `./build-macos-app.sh` 重新生成。
- **原生交互**：保存 `.md` / 导出 HTML / SVG / PNG 使用系统保存面板；「打印 / PDF」使用系统打印面板（可另存为 PDF）；确认框、提示框、打开文件面板均为系统原生对话框。
- **菜单与快捷键**：菜单栏提供 文件（新建 ⌘N / 打开 ⌘O / 保存 ⌘S / 导出 HTML / 打印 ⌘P）、编辑、显示（重新载入 ⌘R / 切换全屏 ⌃⌘F）、窗口 菜单；`Esc` 关闭灯箱。
- **数据位置**：编辑内容与界面设置保存在应用自己的 WebKit 本地存储中（`~/Library/WebKit/com.renzhifan.markdown-flow-studio/`），退出应用时也会自动落盘，下次打开继续上次内容。
- **签名说明**：`dist/` 里的应用为 ad-hoc 临时签名，本机可直接双击打开；若通过微信/AirDrop 等渠道拷到其他 Mac，首次打开需右键 → 打开，或执行 `xattr -dr com.apple.quarantine "/Applications/Markdown Flow Studio.app"`。

重新构建：

```bash
./build-macos-app.sh
```

脚本会编译 `macos/main.swift`（`swiftc`，arm64 + x86_64 合并为通用二进制）、复制网页资源与 `macos/Info.plist`、由 `macos/AppIcon.png` 生成 `AppIcon.icns`、ad-hoc 签名并输出 `dist/Markdown Flow Studio.app` 与 `dist/Markdown Flow Studio-macOS.zip`。需要 macOS 13+ 与 Xcode 命令行工具（`xcode-select --install`，提供 `swiftc` / `sips` / `iconutil` / `codesign`）。修改 `js/`、`css/`、`index.html` 后重新运行一次脚本即可更新应用。

## Chrome 扩展

`chrome-extension/` 是可直接加载的 Manifest V3 扩展（适用于 Chrome 及 Edge 等 Chromium 浏览器），内置完整离线页面，无需联网，仅申请 `storage` 权限（用于记住已打开的工具标签页）。点击浏览器工具栏的扩展图标，会在新标签页打开完整的 Markdown Flow Studio；再次点击会聚焦并复用已打开的标签页，不会重复新开。

| 方式 | 操作 |
| --- | --- |
| 加载已解压（本机使用） | 打开 `chrome://extensions` → 打开右上角「开发者模式」→ 点击「加载已解压的扩展程序」→ 选择本项目的 `chrome-extension/` 目录 |
| 压缩包（商店上传） | `dist/Markdown Flow Studio-chrome-extension.zip` 可直接上传 Chrome 开发者后台（Chrome Web Store）；解压后同样是可直接加载的扩展目录 |

重新构建（修改网页资源或图标后运行，会刷新 `chrome-extension/app/`、`chrome-extension/icons/` 并重新打包 zip）：

```bash
./build-chrome-extension.sh
```

扩展页面与网站功能完全一致：实时预览、Mermaid 图表与灯箱、导出 HTML / SVG / PNG、打印 / PDF、本地自动保存（页面运行在 `chrome-extension://` 源下，数据保存在扩展自己的 `localStorage` 中，与网页版互不影响）。

## 部署到服务器 / 内网

整个目录就是一份纯静态站点，把下列内容原样上传到任意静态托管即可（Nginx、Apache、对象存储、内网文件服务器等）：

```
index.html
css/  js/  vendor/  samples/
```

Nginx 示例：

```nginx
server {
    listen 80;
    server_name md.example.com;
    root /var/www/markdown-flow-studio;
    index index.html;
}
```

页面运行在浏览器端，不会向任何外部域名发起请求，可以完全断网使用。

## 功能

- **实时预览**：基于 Marked 渲染 Markdown，DOMPurify 过滤，Highlight.js 代码高亮；编辑后约 180ms 自动刷新。
- **复杂 Mermaid 图表**：内置 Mermaid 11，`flowchart`、`sequenceDiagram`、`classDiagram`、`stateDiagram`、`erDiagram`、`gantt`、`pie`、`timeline`、`mindmap` 等均可直接写在 ```` ```mermaid ```` 代码块中。图表按原始尺寸渲染，超出预览区可横向滚动；勾选「适应宽度」后自动缩放到预览区宽度。
- **图表工具条**：每张图表上方提供 放大查看 / 导出 SVG / 导出 PNG / 复制代码 / 定位源码（跳到编辑器对应行并高亮）。
- **放大查看（灯箱）**：滚轮以光标为中心缩放、拖动平移、双击放大、适应窗口 / 1:1 还原，并可在灯箱内直接下载 SVG / PNG。点击预览区中的图也能打开灯箱。
- **导出**：导出为可独立打开的 HTML（内联样式与 SVG，不依赖本工具）；图表可单独导出 SVG 或 2x 分辨率 PNG（保留图表背景色）；「打印 / PDF」按 A4 排版并避免图表、表格、代码块被跨页截断。
- **图表主题**：跟随页面 / default / neutral / forest / dark / base 六种配色，切换后所有图表自动重绘。
- **界面**：亮色 / 暗色模式；分栏 / 仅编辑 / 仅预览三种布局；可拖动分隔条调整宽度。
- **文件与持久化**：新建、打开本地 `.md`、保存为 `.md`、拖拽 `.md` 到页面打开；编辑内容与界面设置自动保存到浏览器 `localStorage`，刷新不丢。
- **快捷键**：`Cmd/Ctrl + S` 保存、`Cmd/Ctrl + O` 打开、`Cmd/Ctrl + P` 打印、`Esc` 关闭灯箱。

## 写复杂流程图

````markdown
```mermaid
flowchart TD
    A["买家下单"] --> B{"商品是否在仓?"}
    B -->|是| C["出库"]
    B -->|否| D["采购入库"]
    D --> C
    M["前置：商品主数据"] -.-> C

    classDef note fill:#fff4e1,stroke:#f0cf9a,color:#7a4a00
    classDef decision fill:#f3e8ff,stroke:#c9a2ee,color:#5b2d8e
    class A,D note
    class B decision
```
````

要点：

- `{"...?"}` 表示判断菱形，`["..."]` 表示矩形；标签里用 `<br/>` 换行。
- `-->|文字|` 是带标签的实线箭头，`-.->` 是虚线依赖。
- `subgraph 名称 ... end` 用于分组；`classDef` + `class` 自定义节点配色。
- 完整示例见 `samples/demo.md` 或页面工具栏的「示例」按钮。

## 目录结构

```
markdown-flow-studio/
├── index.html                 # 应用页面（含内置示例文档）
├── css/style.css              # 全部样式（亮/暗主题、打印样式、灯箱）
├── js/app.js                  # 应用逻辑（渲染管线、图表、灯箱、导入导出、持久化）
├── server.mjs                 # 零依赖本地静态服务器
├── 启动.command               # 双击启动（浏览器标签页）
├── 启动（应用窗口）.command    # 双击启动（Chrome 独立应用窗口）
├── .gitignore                 # 忽略 .DS_Store
├── build-macos-app.sh         # 构建 macOS 应用脚本
├── build-chrome-extension.sh  # 构建 Chrome 扩展（同步 app/ 与图标并打包 zip）
├── chrome-extension/          # Chrome 扩展（Manifest V3，可直接「加载已解压的扩展程序」）
│   ├── manifest.json          # 扩展清单
│   ├── background.js          # 点击图标打开 / 聚焦工具标签页
│   ├── icons/                 # 16 / 32 / 48 / 128 图标
│   └── app/                   # 扩展内置的离线页面（由脚本从项目根目录同步）
├── macos/
│   ├── main.swift             # 原生外壳（WKWebView、菜单、保存/打印/对话框、mfs:// 资源协议）
│   ├── Info.plist             # 应用包信息
│   ├── AppIcon.svg / AppIcon.png  # 应用图标源文件（PNG 用于生成 icns）
├── dist/                      # 构建产物（随仓库提供，可用脚本重新生成）
│   ├── Markdown Flow Studio.app
│   ├── Markdown Flow Studio-macOS.zip
│   └── Markdown Flow Studio-chrome-extension.zip
├── samples/demo.md            # 示例文档
└── vendor/                    # 本地化的第三方库
    ├── mermaid.min.js         # Mermaid 11.17.2
    ├── marked.min.js          # Marked 15.0.12
    ├── purify.min.js          # DOMPurify 3.2.4
    ├── highlight.min.js       # Highlight.js 11.11.1 + 亮/暗配色
    └── codemirror.min.js      # CodeMirror 5.65.21 + Markdown/GFM 模式与插件
```

## 常见问题

- **双击 `.app` 提示「无法打开 / 来自身份不明的开发者」**：应用是 ad-hoc 签名，本机构建的版本可直接打开；从其他渠道拷贝来的版本首次需右键 → 打开，或执行 `xattr -dr com.apple.quarantine "/Applications/Markdown Flow Studio.app"`。
- **如何清空应用内的自动保存内容**：菜单「文件 → 新建文档」得到空白文档，工具栏「示例」可恢复示例文档；彻底清除可退出应用后删除 `~/Library/WebKit/com.renzhifan.markdown-flow-studio/`。
- **Windows / Linux 怎么用**：两者均使用浏览器方式——`node server.mjs --port 8080 --open`（或 `python3 -m http.server 8080`）后访问 `http://127.0.0.1:8080/`，也可以直接双击 `index.html`。
- **浏览器要求**：需要支持 ES2020 与 Mermaid 11 的现代浏览器（Chrome / Edge / Safari 15+ / Firefox）。
- **打印为 PDF 时图表被截断**：打印样式已按 A4 优化（横向适应、图表/表格/代码块尽量避免跨页），建议使用应用内「打印 / PDF」或浏览器打印对话框，纸张选 A4。

## 说明

- 浏览器方式下，保存 / 打开使用浏览器的文件下载与文件选择能力；macOS 应用内则使用系统原生的保存/打开/打印面板。
- 自动保存只在当前浏览器或应用本地（`localStorage`），清除站点数据或删除应用的 WebKit 数据目录会一并清除。
- 导出 PNG 使用 `data:` URL 加载 SVG 再绘制到 Canvas，以兼容 Mermaid 的 `<foreignObject>` 标签渲染（不会出现跨域画布污染）。
