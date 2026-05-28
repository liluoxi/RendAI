# AI 浏览器插件 Demo

这是一个“通过浏览器插件调用大模型生成受限前端代码”的最小闭环 Demo。

项目包含两部分：

- `backend-java`：Java 8 + Spring Boot 后端，负责提供业务 API 和 AI 浏览器协议。
- `plugin`：TypeScript + Chrome MV3 插件，负责发现协议、生成受限前端代码、校验、缓存、沙箱渲染和 API 代理。

后端接入说明见：

```text
docs/backend-integration-guide.md
```

当前模型客户端默认是确定性 mock，所以不需要配置大模型 key 也能跑通 Demo。后续接真实模型时，只需要替换插件里的模型客户端。

## 运行后端

```powershell
cd backend-java
mvn spring-boot:run
```

打开：

```text
http://localhost:8080/orders
```

后端协议地址：

```text
http://localhost:8080/.well-known/ai-browser/manifest.json
```

订单 API 示例：

```text
http://localhost:8080/api/orders
http://localhost:8080/api/orders?status=paid&page=1
http://localhost:8080/api/orders/stats
http://localhost:8080/api/customers
http://localhost:8080/api/customers/CUST-001
http://localhost:8080/api/products
http://localhost:8080/api/shipments
http://localhost:8080/api/payments
```

## 构建插件

```powershell
cd plugin
npm install
npm run build
```

然后在 Chrome 扩展管理页面加载这个目录：

```text
plugin/dist
```

## 配置 DeepSeek

插件默认使用内置 mock 生成器，所以不配置模型也可以跑通 Demo。

如果要使用 DeepSeek：

1. 打开 Chrome 扩展管理页面。
2. 找到 `AI Browser Plugin Demo`。
3. 点击“详情”。
4. 打开“扩展程序选项”。
5. 勾选“使用 DeepSeek，不使用内置 mock 生成器”。
6. 填入 DeepSeek API Key。
7. 模型默认使用 `deepseek-v4-flash`，也可以改成 `deepseek-v4-pro`。
8. 点击“保存”。
9. 点击“清空生成缓存”。
10. 刷新 `http://localhost:8080/orders`。

DeepSeek 调用发生在插件 background worker 中，后端仍然不需要接入大模型。

## Demo 流程

1. 用户访问 `http://localhost:8080/orders`。
2. 插件的 content script 检测后端协议。
3. background worker 读取 manifest，并匹配当前路由。
4. 插件请求模型客户端生成受限前端代码。
5. 插件校验生成结果，并写入缓存。
6. content script 注入 sandbox iframe。
7. sandbox iframe 执行受限 runtime 并渲染页面。
8. 页面中的 API 调用通过插件 bridge 转发给后端。
9. 订单页的 `Order Analytics` 按钮会跳转到 `/order-stats`，并调用 `getOrderStats` 接口渲染统计页面。
10. Demo 还包含客户、商品、发货、支付页面，用于验证多路由、多 API 的模型渲染能力。

## 调试面板

插件渲染出的页面右下角有 `Debug` 按钮。

打开后可以看到：

- 当前路由和页面类型。
- 当前页面是否命中生成缓存。
- 模型生成代码使用了哪些后端 API。
- 模型生成代码使用了哪些 runtime API。
- 最近 20 条 API 调用记录。
- 当前路由协议。
- 完整 manifest。
- 模型生成的受限前端代码。

这个面板用于后续接真实大模型时排查问题，比如接口字段不匹配、模型生成代码不合法、缓存没有更新、危险操作没有声明等。

## 当前边界

这个 Demo 有意保持第一版范围很小：

- 后端不接入大模型，只提供协议和 API。
- 插件负责模型生成、缓存、校验、沙箱运行和 API 调用。
- `plugin/src/background/model-client.ts` 是替换真实大模型调用的入口。
- 模型生成的代码被限制在 `runtime.ui`、`runtime.api` 和 `runtime.router` 内。
- 生成代码不能直接调用 `fetch`，必须通过插件代理访问后端 API。
- 生成代码不能直接访问宿主页面 DOM。

## 受限前端代码形态

模型生成的不是完整自由前端项目，而是一个受限页面函数：

```js
function Page(runtime) {
  const { ui, api, router } = runtime;

  return ui.page({
    title: "订单管理",
    children: [
      ui.table({
        source: api.query("listOrders", {
          status: "$filters.status",
          page: "$pagination.page"
        }),
        columns: [
          { key: "id", title: "订单号" },
          { key: "customerName", title: "客户" },
          { key: "status", title: "状态", format: "status" },
          { key: "amount", title: "金额", format: "currency" }
        ],
        rowActions: [
          {
            label: "发货",
            dangerous: true,
            confirm: "确认将该订单标记为已发货？",
            onClick: row => api.mutate("shipOrder", { id: row.id })
          }
        ]
      })
    ]
  });
}
```

插件会把这段代码放到 sandbox iframe 中执行，并只暴露受控 runtime。

## 替换真实模型

当前已经接入 DeepSeek。模型调用入口在：

```text
plugin/src/background/model-client.ts
```

真实模型返回结构保持为：

```json
{
  "type": "restricted_frontend_module",
  "runtimeVersion": "1.0",
  "route": "/orders",
  "code": "function Page(runtime) { ... }",
  "usedApis": ["listOrders", "shipOrder"],
  "usedRuntimeApis": ["ui.page", "ui.table", "api.query", "api.mutate"],
  "assumptions": []
}
```

生成后仍然需要保留校验逻辑。当前 background worker 会拒绝包含以下能力的生成代码：

```text
fetch
XMLHttpRequest
document
window
eval
Function
```

## 推荐下一步

1. 接入真实大模型调用。
2. 增加生成失败后的自动修复循环。
3. 扩展 `resource.detail` 和 `resource.form` 页面类型。
4. 加强协议 schema 校验和 API 返回字段匹配校验。
5. 增加真实模型输入预览和重新生成按钮。
