# AI 浏览器插件后端接入手册

本文档面向希望接入 AI 浏览器插件的后端项目。接入方按照本文档提供协议描述和业务 API 后，插件会读取后端 manifest，将页面意图、API 能力和响应结构交给大模型生成受限前端页面，并在浏览器沙箱中渲染。

## 1. 设计边界

### 1.1 后端负责什么

接入后端负责提供真实业务能力和业务语义，包括：

- 系统名称与业务范围说明。
- 可访问页面路由。
- 每个页面的标题、页面类型、业务实体、页面意图。
- 每个页面允许使用的 API 列表。
- API 的 HTTP 方法、路径、参数、响应结构、危险操作说明。
- 真实业务数据查询、详情、创建、修改、删除或动作接口。
- 认证、鉴权、权限校验和数据安全。

### 1.2 插件负责什么

插件只负责通用能力，不应写入任何具体业务逻辑：

- 读取后端 `/.well-known/ai-browser/manifest.json`。
- 匹配当前浏览器路径对应的 route。
- 将 manifest、route、apis、theme 等输入发送给大模型。
- 校验大模型返回的受限前端模块。
- 在沙箱里执行受限 `Page(runtime)` 函数。
- 提供受限 UI runtime：`ui.page`、`ui.toolbar`、`ui.select`、`ui.button`、`ui.table`。
- 代理 API 调用：`api.query`、`api.mutate`。
- 提供路由跳转：`router.push`。
- 缓存生成结果和提供调试信息。

### 1.3 明确禁止的设计

- 插件中不应硬编码接入方的业务实体、字段、页面、接口路径或业务文案。
- 插件中不应写死某个系统的页面结构。
- 大模型不应直接调用业务 API，只能生成对 runtime API 的调用。
- 大模型不应使用 `fetch`、`document`、`window`、React、JSX、HTML 字符串或外部依赖。
- 后端不能假设插件知道业务含义，所有业务含义都必须在 manifest 中说明。

## 2. 接入流程

1. 后端实现业务 API。
2. 后端实现协议入口：

```http
GET /.well-known/ai-browser/manifest.json
```

3. manifest 中声明站点信息、路由、API 能力和响应结构。
4. 浏览器访问业务页面，例如 `/resources` 或 `/resources/{id}`。
5. 插件读取 manifest，匹配 route。
6. 插件调用大模型生成受限页面模块。
7. 插件在沙箱中渲染页面。
8. 页面通过插件 runtime 调用后端 API。

## 3. 协议入口

后端必须提供固定路径：

```http
GET /.well-known/ai-browser/manifest.json
```

响应类型建议：

```http
Content-Type: application/json; charset=utf-8
```

示例：

```http
GET https://your-domain.example/.well-known/ai-browser/manifest.json
```

## 4. manifest 顶层结构

```json
{
  "version": "1.0",
  "apiBase": "https://your-domain.example/api",
  "auth": {
    "type": "cookie"
  },
  "site": {
    "name": "业务系统名称",
    "description": "描述这个系统管理什么业务、有哪些核心对象、用户希望完成哪些操作"
  },
  "theme": {
    "mode": "light",
    "primaryColor": "#2563eb",
    "density": "compact"
  },
  "routes": [],
  "apis": {}
}
```

| 字段 | 必填 | 类型 | 说明 |
|---|---:|---|---|
| `version` | 是 | string | 协议版本，当前使用 `1.0` |
| `apiBase` | 是 | string | 业务 API 基础地址，可以是绝对地址 |
| `auth` | 否 | object | 认证方式说明 |
| `auth.type` | 否 | string | 可使用 `cookie`、`bearer`、`none` |
| `site.name` | 是 | string | 系统名称 |
| `site.description` | 是 | string | 系统业务范围、核心实体和用户目标 |
| `theme` | 否 | object | 页面主题偏好 |
| `routes` | 是 | array | 页面路由定义 |
| `apis` | 是 | object | API 能力定义，key 为 API id |

## 5. route 结构

每个可由插件生成页面的路径都必须声明在 `routes` 中。

```json
{
  "path": "/resources",
  "title": "资源列表",
  "pageType": "resource.list",
  "entity": "resource",
  "intent": "展示资源列表，支持筛选、分页、查看详情和执行允许的行操作",
  "apis": ["listResources"],
  "features": ["filter", "pagination", "navigation"]
}
```

| 字段 | 必填 | 类型 | 说明 |
|---|---:|---|---|
| `path` | 是 | string | 页面路径，支持 `/resources/{id}` 形式的路径参数 |
| `title` | 是 | string | 页面标题。插件和模型应从这里取标题，不应硬编码 |
| `pageType` | 是 | string | 页面类型 |
| `entity` | 是 | string | 当前页面主要业务实体，建议使用稳定英文标识 |
| `intent` | 是 | string | 页面目标和交互要求，越清晰越稳定 |
| `apis` | 是 | string[] | 当前页面允许使用的 API id |
| `features` | 否 | string[] | 页面能力提示，如筛选、分页、行操作、导航 |

推荐 `pageType`：

| pageType | 说明 |
|---|---|
| `resource.list` | 资源列表页 |
| `resource.detail` | 资源详情页 |
| `resource.form` | 表单页 |
| `dashboard` | 仪表盘、统计页 |
| `settings` | 设置页 |
| `workflow` | 流程或任务处理页 |

路径参数示例：

```json
{
  "path": "/resources/{id}",
  "title": "资源详情",
  "pageType": "resource.detail",
  "entity": "resource",
  "intent": "展示单个资源的详细信息，并提供返回列表的入口",
  "apis": ["getResource"]
}
```

当用户访问：

```text
/resources/RES-001
```

插件会解析出：

```json
{
  "id": "RES-001"
}
```

大模型生成页面时可通过：

```javascript
runtime.route.params.id
```

读取路径参数。

## 6. API 结构

每个 route 引用的 API 都必须在 `apis` 中声明。

```json
{
  "listResources": {
    "method": "GET",
    "path": "/resources",
    "description": "查询资源列表",
    "params": {
      "keyword": {
        "type": "string",
        "description": "搜索关键字"
      },
      "status": {
        "type": "string",
        "enum": ["enabled", "disabled"],
        "description": "资源状态"
      },
      "page": {
        "type": "number",
        "description": "页码，从 1 开始"
      }
    },
    "response": {
      "type": "object",
      "properties": {
        "items": {
          "type": "array",
          "description": "资源行数据",
          "items": {
            "type": "object",
            "properties": {
              "id": { "type": "string", "description": "资源唯一标识" },
              "name": { "type": "string", "description": "资源名称" },
              "status": { "type": "string", "description": "资源状态" },
              "createdAt": { "type": "string", "format": "date-time", "description": "创建时间" }
            }
          }
        },
        "total": {
          "type": "number",
          "description": "总行数"
        }
      }
    }
  }
}
```

| 字段 | 必填 | 类型 | 说明 |
|---|---:|---|---|
| `method` | 是 | string | HTTP 方法：`GET`、`POST`、`PUT`、`PATCH`、`DELETE` |
| `path` | 是 | string | 相对 `apiBase` 的路径，支持 `/resources/{id}` |
| `description` | 是 | string | API 功能说明，必须清晰 |
| `params` | 否 | object | 路径参数或查询参数说明 |
| `body` | 否 | object | 请求体结构说明，适用于写操作 |
| `response` | 是 | object | 响应结构说明 |
| `dangerous` | 否 | boolean | 是否为危险操作 |
| `confirmRequired` | 否 | boolean | 是否必须二次确认 |

## 7. 响应数据约定

### 7.1 列表接口

列表接口建议统一返回：

```json
{
  "items": [
    {
      "id": "RES-001",
      "name": "示例资源",
      "status": "enabled",
      "createdAt": "2026-05-28T10:00:00+08:00"
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 20
}
```

插件渲染表格时会优先读取 `items`。

### 7.2 详情接口

详情接口可以返回普通对象：

```json
{
  "id": "RES-001",
  "name": "示例资源",
  "status": "enabled",
  "description": "资源说明",
  "createdAt": "2026-05-28T10:00:00+08:00"
}
```

### 7.3 统计接口

统计接口建议返回 `items`，便于模型渲染为表格或指标列表：

```json
{
  "items": [
    {
      "key": "totalCount",
      "label": "总数量",
      "value": 128
    },
    {
      "key": "activeCount",
      "label": "启用数量",
      "value": 96
    }
  ]
}
```

### 7.4 错误响应

建议统一错误格式：

```json
{
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "资源不存在"
  }
}
```

并使用合适 HTTP 状态码，例如 `400`、`401`、`403`、`404`、`409`、`500`。

## 8. 危险操作声明

所有会修改数据、删除数据、提交审批、改变状态或触发外部动作的 API，都应明确声明：

```json
{
  "disableResource": {
    "method": "POST",
    "path": "/resources/{id}/disable",
    "description": "停用指定资源",
    "params": {
      "id": {
        "type": "string",
        "description": "资源唯一标识"
      }
    },
    "dangerous": true,
    "confirmRequired": true,
    "response": {
      "type": "object",
      "description": "操作结果"
    }
  }
}
```

插件会要求模型为危险操作生成确认交互。

## 9. 命名建议

命名不强制，但建议稳定、清晰、可读。

| 类型 | 建议格式 | 示例 |
|---|---|---|
| 列表接口 | `list{Entities}` | `listResources` |
| 详情接口 | `get{Entity}` | `getResource` |
| 创建接口 | `create{Entity}` | `createResource` |
| 更新接口 | `update{Entity}` | `updateResource` |
| 删除接口 | `delete{Entity}` | `deleteResource` |
| 动作接口 | `{verb}{Entity}` | `disableResource` |
| 统计接口 | `get{Entity}Stats` | `getResourceStats` |

常用字段建议：

| 字段 | 说明 |
|---|---|
| `id` | 主键或唯一标识 |
| `name` | 名称 |
| `title` | 标题 |
| `status` | 状态 |
| `type` | 类型 |
| `amount` | 金额 |
| `count` | 数量 |
| `createdAt` | 创建时间 |
| `updatedAt` | 更新时间 |
| `items` | 列表数据 |
| `total` | 总数 |

## 10. 认证、跨域与权限

### 10.1 Cookie 认证

如果使用 cookie：

```json
{
  "auth": {
    "type": "cookie"
  }
}
```

后端应确保业务页面和 API 在同源或允许凭证请求。插件代理 API 时会带上凭证。

### 10.2 Bearer 认证

如果使用 bearer：

```json
{
  "auth": {
    "type": "bearer"
  }
}
```

具体 token 获取方式需要接入方和插件侧另行约定。当前推荐优先使用 cookie 或同源 session。

### 10.3 插件权限

Chrome MV3 扩展需要在 `host_permissions` 和 CSP `connect-src` 中允许目标后端域名。新增接入域名时，需要同步更新插件 manifest 或提供可配置的构建版本。

## 11. 最小完整 manifest 示例

```json
{
  "version": "1.0",
  "apiBase": "https://your-domain.example/api",
  "auth": {
    "type": "cookie"
  },
  "site": {
    "name": "示例业务系统",
    "description": "管理某类业务资源，支持列表查询、详情查看和状态操作"
  },
  "theme": {
    "mode": "light",
    "primaryColor": "#2563eb",
    "density": "compact"
  },
  "routes": [
    {
      "path": "/resources",
      "title": "资源列表",
      "pageType": "resource.list",
      "entity": "resource",
      "intent": "展示资源列表，支持状态筛选、查看详情和停用操作",
      "apis": ["listResources", "disableResource"],
      "features": ["filter", "rowActions", "navigation"]
    },
    {
      "path": "/resources/{id}",
      "title": "资源详情",
      "pageType": "resource.detail",
      "entity": "resource",
      "intent": "展示单个资源的详细信息，并提供返回列表的入口",
      "apis": ["getResource"],
      "features": ["navigation"]
    }
  ],
  "apis": {
    "listResources": {
      "method": "GET",
      "path": "/resources",
      "description": "查询资源列表",
      "params": {
        "status": {
          "type": "string",
          "enum": ["enabled", "disabled"],
          "description": "资源状态"
        }
      },
      "response": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "description": "资源行数据"
          },
          "total": {
            "type": "number",
            "description": "总行数"
          }
        }
      }
    },
    "getResource": {
      "method": "GET",
      "path": "/resources/{id}",
      "description": "查询单个资源详情",
      "params": {
        "id": {
          "type": "string",
          "description": "资源唯一标识"
        }
      },
      "response": {
        "type": "object",
        "description": "资源详情"
      }
    },
    "disableResource": {
      "method": "POST",
      "path": "/resources/{id}/disable",
      "description": "停用指定资源",
      "params": {
        "id": {
          "type": "string",
          "description": "资源唯一标识"
        }
      },
      "dangerous": true,
      "confirmRequired": true,
      "response": {
        "type": "object",
        "description": "操作结果"
      }
    }
  }
}
```

## 12. 后端实现检查清单

上线或联调前确认：

- `GET /.well-known/ai-browser/manifest.json` 可以被浏览器访问。
- manifest 返回合法 JSON。
- `version`、`apiBase`、`site`、`routes`、`apis` 均存在。
- 每个 route 的 `path` 与真实浏览器路径匹配。
- 每个 route 的 `apis` 都能在 `apis` 表中找到。
- 每个 API 的 `method`、`path`、`description`、`response` 完整。
- API 路径参数名称与 route 路径参数名称一致。
- 列表接口优先返回 `{ items, total }`。
- 字段说明尽量完整，尤其是状态枚举、金额、时间、布尔字段。
- 修改类接口声明 `dangerous` 和 `confirmRequired`。
- 权限校验在后端完成，不能依赖插件隐藏按钮来保护数据。
- 错误响应使用清晰的错误码和错误消息。
- 目标域名已加入插件允许访问范围。
- 使用插件 Debug 面板确认 manifest、model input、generated code、API logs 正常。

## 13. 给 AI 的后端接入开发提示词

下面提示词可复制给 AI，让 AI 帮另一个后端项目实现符合本插件要求的接入层。使用时把尖括号内容替换为真实项目信息。

```text
你是一名资深后端工程师。请为现有后端项目接入“AI 浏览器插件协议”。

目标：
让浏览器插件可以读取后端提供的 manifest，理解该系统有哪些页面、每个页面可以使用哪些 API、API 的参数和响应结构，然后通过大模型生成受限前端页面。

重要设计原则：
1. 插件不包含任何本项目业务逻辑。
2. 所有业务页面、实体、字段、操作、接口语义都必须由后端 manifest 提供。
3. 后端必须继续负责认证、鉴权、数据校验和业务安全。
4. manifest 要足够清晰，让大模型可以仅根据 manifest 生成页面。

项目信息：
- 后端技术栈：<填写 Spring Boot / Node.js / Go / Python 等>
- 服务基础地址：<填写服务地址>
- API 前缀：<填写 /api 或其他前缀>
- 认证方式：<cookie / bearer / none>
- 系统名称：<填写系统名称>
- 系统描述：<填写系统管理的业务范围>
- 核心业务实体：<列出实体，例如 resource、user、ticket 等>
- 需要暴露给插件的页面：<列出页面路径、标题和目标>
- 已有 API：<列出已有 API 方法、路径、用途、参数、响应示例>

请完成以下任务：

一、实现协议入口
实现固定接口：
GET /.well-known/ai-browser/manifest.json
返回 Content-Type: application/json; charset=utf-8。

二、生成 manifest
manifest 顶层必须包含：
- version: "1.0"
- apiBase: 当前业务 API 基础地址
- auth.type: cookie / bearer / none
- site.name
- site.description
- theme，可选
- routes
- apis

三、routes 要求
为每个可访问页面声明 route：
- path: 浏览器页面路径，支持 /resources/{id}
- title: 中文页面标题
- pageType: resource.list / resource.detail / resource.form / dashboard / settings / workflow
- entity: 核心业务实体英文标识
- intent: 中文描述页面目标、主要交互和导航要求
- apis: 当前页面允许调用的 API id 数组
- features: 可选，例如 filter、pagination、rowActions、navigation

四、apis 要求
为每个 route.apis 引用的 API 声明：
- method: GET / POST / PUT / PATCH / DELETE
- path: 相对 apiBase 的路径，支持 /resources/{id}
- description: 中文说明 API 的业务作用
- params: 查询参数和路径参数说明
- body: 写操作请求体说明，可选
- response: 响应结构说明，尽量写出字段 properties
- dangerous: 修改、删除、提交、状态变更类接口设置为 true
- confirmRequired: 需要用户确认的操作设置为 true

五、响应格式建议
列表接口优先返回：
{
  "items": [ ... ],
  "total": 0,
  "page": 1,
  "pageSize": 20
}

详情接口返回普通对象。
统计接口可返回：
{
  "items": [
    { "key": "...", "label": "...", "value": 0 }
  ]
}

六、安全要求
- 所有权限必须由后端校验。
- 不要因为插件会生成页面就跳过鉴权。
- 危险操作必须在后端再次校验。
- 返回给 manifest 的 API 只应包含允许插件使用的能力。

七、请输出
1. 需要新增或修改的后端代码。
2. manifest 的完整 JSON 示例。
3. 每个 route 对应哪些 API 的说明表。
4. API 响应示例。
5. 本地验证步骤。
6. 接入检查清单。

请按照当前项目的代码风格实现，不要引入不必要的新依赖。
```

## 14. 给 AI 的 manifest 质量优化提示词

如果后端已经有初版 manifest，可以把 manifest 发给 AI，并使用下面提示词优化质量：

```text
请审查下面的 AI 浏览器插件 manifest，目标是让大模型可以稳定生成业务页面。

请检查：
1. routes 是否覆盖用户需要访问的页面。
2. 每个 route 的 title、pageType、entity、intent 是否清晰。
3. 每个 route.apis 是否都能在 apis 中找到。
4. API description 是否足够表达业务用途。
5. params、body、response 是否足够详细。
6. 列表接口是否返回 items 和 total。
7. 危险操作是否声明 dangerous 和 confirmRequired。
8. 路径参数名称是否一致。
9. 是否有插件不应知道但后端应该描述的业务语义遗漏。
10. 是否存在敏感字段不应暴露给插件。

请输出：
- 问题列表。
- 修改建议。
- 优化后的 manifest JSON。

manifest：
<粘贴 manifest JSON>
```
