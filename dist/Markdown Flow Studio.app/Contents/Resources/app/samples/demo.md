# Markdown Flow Studio

本地离线运行的 Markdown 实时预览工具，支持 **Mermaid 复杂流程图**、代码高亮、导出 HTML 与打印 PDF。

> 左侧编辑，右侧即时预览；所有内容只保存在浏览器本地，无需联网。

## 一、示例：复杂流程图（顺丰仓配接口全流程）

下面是一张包含**判断分支、跨分支跳转、彩色分组、虚线前置依赖**的复杂流程图，直接用 `mermaid` 代码块编写：

```mermaid
flowchart TD
    A["买家在第三方平台下单"] --> B{"商品是否已在顺丰仓?"}
    B -->|是| C["仓内库存建立<br/>RT_INVENTORY_QUERY_SERVICE 可查"]
    B -->|否| D["商家 / 供应商备货入仓"]
    D --> E["PURCHASE_ORDER_SERVICE<br/>入库单：采购入库 / 退货入库 / 调拨入库"]
    E --> F["INBOUND_PUSH_SERVICE 入库单明细推送<br/>RECEIPT_SERIAL_NUMBER_SERVICE 入库序列号"]
    F --> G["INBOUND_ORDER_STATUS_PUSH<br/>状态回传：收货完成 / 部分收货 / 异常"]
    G --> H{"是否取消入库单?"}
    H -->|否| C
    H -->|部分收货需关单| I["CLOSE_PURCHASE_ORDER 入库单关单<br/>仅百川OMS"]
    H -->|是 必须在收货前| J["CANCEL_PURCHASE_ORDER_SERVICE<br/>入库单取消"]
    C --> K["INVENTORY_BALANCE_SERVICE<br/>每日库存对账推送"]
    C --> L["SCC_SALE_ORDER_SERVICE<br/>出库单：销售出库，收件人=买家"]
    M["前置：ITEM_SERVICE 商品主数据 必须先于出入库单<br/>ITEM_QUERY_SERVICE 校验 / ITEM_CHANGE_PUSH_SERVICE 回推<br/>CLOUD_PRINT_SERVICE 面单打印"] -.-> L
    L --> N["顺丰仓作业：拣货 → 包装 → 发货确认"]
    N --> O["PACKAGE_DETAIL_PUSH_SERVICE<br/>包裹查验状态推送"]
    N --> P["OUTBOUND_DETAIL_PUSH_SERVICE<br/>出库明细三层 包裹层为最终事实"]
    N --> Q{"取消 / 拦截时机?"}
    Q -->|发货前| R["CANCEL_SALE_ORDER_SERVICE<br/>出库单取消"]
    Q -->|发货后| S["INTERCEPT_SERVICE<br/>包裹拦截"]

    classDef note fill:#fff4e1,stroke:#f0cf9a,color:#7a4a00
    classDef decision fill:#f3e8ff,stroke:#c9a2ee,color:#5b2d8e
    classDef service fill:#e8f0ff,stroke:#9fb9e8,color:#1f3b70
    classDef danger fill:#ffecec,stroke:#eba5a5,color:#8a1f1f
    classDef data fill:#fff3d6,stroke:#e8c27a,color:#7a5300
    classDef ok fill:#e4f6e9,stroke:#8fca9f,color:#215c35

    class A,D note
    class B,H,Q decision
    class E,F,G,L,N service
    class I,J,R,S danger
    class C,K data
    class M,O,P ok
```

每个图表上方都有工具条：**放大查看**（支持滚轮缩放与拖动）、导出 **SVG / PNG**、**复制代码**、**定位源码**。

## 二、更多 Mermaid 示例

### 时序图

```mermaid
sequenceDiagram
    autonumber
    participant U as 用户
    participant W as 编辑器
    participant M as Mermaid 引擎
    U->>W: 输入 Markdown
    W->>M: 解析 mermaid 代码块
    M-->>W: 返回 SVG
    W-->>U: 实时刷新右侧预览
    Note over W,M: 全部在浏览器本地完成
```

### 带子图的分支流程

```mermaid
flowchart LR
    subgraph 收货
        A1[预约送货] --> A2{质检是否通过?}
    end
    subgraph 上架
        B1[生成上架单] --> B2[库位分配]
    end
    A2 -->|通过| B1
    A2 -->|不通过| A3[退货处理]
```

Mermaid 还支持状态图、类图、ER 图、甘特图、饼图、时间线、思维导图等写法，都可以直接写在 mermaid 代码块里。

## 三、Markdown 常用语法

| 功能     | 写法             | 效果           |
| -------- | ---------------- | -------------- |
| 标题     | `## 标题`      | 分级标题       |
| 加粗     | `**文字**`     | **文字** |
| 行内代码 | `` `code` ``     | `code`       |
| 任务列表 | `- [x] 已完成` | 勾选效果       |
| 表格     | 竖线分隔         | 自动渲染       |

- [X] 实时预览与本地自动保存
- [X] 复杂 Mermaid 流程图渲染
- [X] 图表放大、缩放、导出 SVG / PNG
- [ ] 写下属于你自己的文档

```js
// 普通代码块同样支持语法高亮
function greet(name) {
  return `Hello, ${name}!`;
}
```

## 四、快捷键

| 快捷键           | 作用              |
| ---------------- | ----------------- |
| `Cmd/Ctrl + S` | 保存为 .md 文件   |
| `Cmd/Ctrl + O` | 打开本地 .md 文件 |
| `Cmd/Ctrl + P` | 打印 / 另存为 PDF |
| `Esc`          | 关闭放大预览      |
