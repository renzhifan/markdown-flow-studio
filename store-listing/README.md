# Chrome Web Store 上架材料 · Markdown Flow Studio

本目录是上传到 Chrome 开发者后台（<https://chrome.google.com/webstore/devconsole>）所需的全部素材与填写内容。

## 文件清单

| 用途 | 文件 |
| --- | --- |
| 上传包 | `dist/Markdown Flow Studio-chrome-extension.zip` |
| 商店截图（1280×800，1 张） | `store-listing/screenshots/01-main.png` |
| 小型宣传图（440×280） | `store-listing/promo-440x280.png` |
| 商店图标（128×128） | `chrome-extension/icons/icon128.png`（也会自动取包内图标） |

## 商店信息

- **语言**：中文（简体）
- **类别**：开发者工具（Developer Tools）
- **名称**：`Markdown Flow Studio · Markdown 实时预览`
- **简短说明**（≤132 字符）：`离线 Markdown + Mermaid 实时预览：流程图、代码高亮、图表缩放、导出 HTML / SVG / PNG 与 PDF。`
- **详细说明**：

```text
Markdown Flow Studio 是一个完全离线运行的 Markdown + Mermaid 实时预览工具，点击浏览器工具栏图标即可在新标签页打开完整工作区，所有内容仅在本地处理，不会上传到任何服务器。

主要功能
• 实时预览：左侧编辑 Markdown，右侧实时渲染，支持 GFM 表格、任务列表、代码高亮
• 复杂 Mermaid 图表：内置 Mermaid 11，支持 flowchart、sequenceDiagram、classDiagram、stateDiagram、erDiagram、gantt、pie、timeline、mindmap 等，图表超出预览区可横向滚动或适应宽度
• 图表工具条与灯箱：每张图表可放大查看、滚轮缩放、拖动平移、适应窗口 / 1:1 还原，并可单独导出 SVG / 2x PNG 或定位到源码行
• 导出：导出为可独立打开的 HTML（内联样式与 SVG），支持打印 / 另存为 PDF，按 A4 排版避免图表与表格跨页截断
• 图表主题与界面：跟随页面 / default / neutral / forest / dark / base 六种配色，亮色 / 暗色模式，分栏 / 仅编辑 / 仅预览三种布局
• 文件与持久化：新建、打开本地 .md、保存为 .md、拖拽 .md 打开，编辑内容与设置自动保存在本地
• 快捷键：Cmd/Ctrl + S 保存、Cmd/Ctrl + O 打开、Cmd/Ctrl + P 打印、Esc 关闭灯箱

权限说明
• storage：仅用于记住已打开的工具标签页，再次点击图标时聚焦复用，不收集任何用户数据

无网络请求、无追踪、无分析，断网也能正常使用。
```

## 隐私权规范

- **单一用途说明**：在新标签页中打开并运行内置的离线 Markdown + Mermaid 编辑与实时预览页面，供用户本地编写文档、查看图表并导出。
- **权限理由（storage）**：在浏览器会话存储中记录已打开的工具标签页 ID，再次点击扩展图标时聚焦并复用该标签页，避免重复新开；不存储或传输用户文档内容（用户编辑的内容仅保存在扩展页面自身的 localStorage 中，不会离开本机）。
- **是否收集用户数据**：否（不收集、不出售、不传输任何用户数据，无分析或追踪）。
- **是否使用远程代码**：否（所有脚本与第三方库均打包在扩展内）。
- **隐私政策网址**：可不填（不收集用户数据）；如需填写可使用仓库地址。

## 上传步骤

1. 打开 <https://chrome.google.com/webstore/devconsole> 并登录 Google 账号（首次使用需注册开发者账号，一次性 5 美元）。
2. 点击「新增项目」，选择 `dist/Markdown Flow Studio-chrome-extension.zip` 上传。
3. 进入「商店信息」页：语言选中文（简体），按上面内容填写名称、简短说明、详细说明，类别选「开发者工具」；上传 `store-listing/screenshots/01-main.png` 与 `store-listing/promo-440x280.png`；商店图标如未自动带出则上传 `chrome-extension/icons/icon128.png`。
4. 进入「隐私权规范」页：按上面的单一用途说明与权限理由填写；「是否收集用户数据」选否，「是否使用远程代码」选否。
5. 点击「提交审核」，首次审核通常 1–3 个工作日。

## 可选：API 自动上传

注册开发者账号并创建项目后，可在 Google Cloud 启用 Chrome Web Store API，生成 OAuth 客户端 ID / 密钥与刷新令牌，然后使用官方 CLI 上传（凭据放在本机环境变量或本地配置中，不要提交到仓库）：

```bash
npx chrome-webstore-upload-cli upload \
  --source "dist/Markdown Flow Studio-chrome-extension.zip" \
  --extension-id "<扩展 ID>" \
  --client-id "<CLIENT_ID>" \
  --client-secret "<CLIENT_SECRET>" \
  --refresh-token "<REFRESH_TOKEN>"
```
