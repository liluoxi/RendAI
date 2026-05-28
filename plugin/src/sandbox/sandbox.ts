import type { ApiCallResponse, PrepareResponse } from "../shared/types";

type VNode = PageNode | ToolbarNode | SelectNode | ButtonNode | TableNode;

type PageNode = {
  kind: "page";
  title: string;
  subtitle?: string;
  children: VNode[];
};

type ToolbarNode = {
  kind: "toolbar";
  children: VNode[];
};

type SelectNode = {
  kind: "select";
  label: string;
  bind: string;
  options: Array<{ label: string; value: string }>;
};

type ButtonNode = {
  kind: "button";
  label: string;
  variant?: "primary" | "default";
  onClick: () => unknown;
};

type TableNode = {
  kind: "table";
  source: QueryDescriptor;
  emptyText?: string;
  columns: Array<{ key: string; title: string; format?: "currency" | "datetime" | "status" }>;
  rowActions?: Array<{
    label: string;
    dangerous?: boolean;
    confirm?: string;
    visibleWhen?: {
      field: string;
      equals?: unknown;
      notEquals?: unknown;
    };
    onClick: (row: Record<string, unknown>) => unknown;
  }>;
};

type QueryDescriptor = {
  kind: "query";
  apiId: string;
  params: Record<string, unknown>;
  then?: Promise<unknown>["then"];
  catch?: Promise<unknown>["catch"];
  finally?: Promise<unknown>["finally"];
};

type AppState = {
  filters: Record<string, unknown>;
  pagination: {
    page: number;
  };
};

type ApiLog = {
  id: string;
  apiId: string;
  params: Record<string, unknown>;
  status: "pending" | "success" | "error";
  startedAt: string;
  durationMs?: number;
  responsePreview?: unknown;
};

type Runtime = ReturnType<typeof createRuntime>;

const appElement = document.getElementById("app");
if (!appElement) {
  throw new Error("Missing #app container");
}
const app = appElement;

const state: AppState = {
  filters: {},
  pagination: {
    page: 1
  }
};

const apiLogs: ApiLog[] = [];
const pendingApiCalls = new Map<string, (response: ApiCallResponse) => void>();

let activePrepare: PrepareResponse | undefined;
let activePageFactory: ((runtime: Runtime) => VNode) | undefined;
let debugOpen = false;
let runtimeFallbackReason: string | undefined;
let progressStartedAt = performance.now();
let progressTimer: number | undefined;

installStyles();
renderProgress("AI \u63d2\u4ef6\u6c99\u7bb1\u5df2\u52a0\u8f7d\uff0c\u7b49\u5f85\u521d\u59cb\u5316...");

window.addEventListener("message", (event) => {
  if (event.data?.source !== "ai-browser-content") {
    return;
  }

  if (event.data.type === "PROGRESS") {
    renderProgress(String(event.data.message ?? "AI \u63d2\u4ef6\u6b63\u5728\u51c6\u5907..."));
  }

  if (event.data.type === "PREPARE_ERROR") {
    stopProgressTimer();
    renderError(String(event.data.reason ?? "Prepare failed"));
  }

  if (event.data.type === "INIT") {
    void init(event.data.payload as PrepareResponse);
  }

  if (event.data.type === "API_RESULT") {
    const resolve = pendingApiCalls.get(event.data.requestId);
    if (resolve) {
      pendingApiCalls.delete(event.data.requestId);
      resolve(event.data.response as ApiCallResponse);
    }
  }
});

async function init(prepare: PrepareResponse): Promise<void> {
  stopProgressTimer();
  activePrepare = prepare;
  activePageFactory = undefined;
  runtimeFallbackReason = undefined;
  state.filters = {};
  state.pagination.page = 1;
  if (!prepare.ok) {
    renderError(prepare.reason);
    return;
  }

  try {
    activePageFactory = compilePageFactory(prepare.generated.code);
    await renderPage();
  } catch (error) {
    await useFallbackOrRenderError(error instanceof Error ? error.message : String(error));
  }
}

function renderProgress(message: string): void {
  if (typeof progressTimer === "undefined") {
    progressStartedAt = performance.now();
    progressTimer = window.setInterval(() => {
      const current = document.querySelector<HTMLElement>("[data-ai-progress-elapsed]");
      if (current) {
        current.textContent = `${Math.round((performance.now() - progressStartedAt) / 1000)}s`;
      }
    }, 500);
  }

  const panel = document.createElement("main");
  panel.className = "ai-progress-page";

  const card = document.createElement("section");
  card.className = "ai-progress-card";

  const title = document.createElement("h1");
  title.textContent = "AI \u6d4f\u89c8\u5668\u63d2\u4ef6";

  const body = document.createElement("p");
  body.textContent = message;

  const meta = document.createElement("div");
  meta.className = "ai-progress-meta";
  meta.innerHTML = `Elapsed <span data-ai-progress-elapsed>0s</span>`;

  const bar = document.createElement("div");
  bar.className = "ai-progress-bar";
  const fill = document.createElement("span");
  bar.appendChild(fill);

  card.append(title, body, meta, bar);
  panel.appendChild(card);
  app.replaceChildren(panel);
}

function stopProgressTimer(): void {
  if (typeof progressTimer !== "undefined") {
    window.clearInterval(progressTimer);
    progressTimer = undefined;
  }
}

function compilePageFactory(code: string): (runtime: Runtime) => VNode {
  const forbidden = ["fetch(", "XMLHttpRequest", "document.", "window.", "eval(", "Function("];
  for (const token of forbidden) {
    if (code.includes(token)) {
      throw new Error(`Restricted code contains forbidden token: ${token}`);
    }
  }

  const pageFactory = new Function(`"use strict"; return (${code});`)();
  if (typeof pageFactory !== "function") {
    throw new Error("Generated code did not return a Page function");
  }
  return pageFactory as (runtime: Runtime) => VNode;
}

async function renderPage(): Promise<void> {
  if (!activePrepare?.ok || !activePageFactory) {
    return;
  }

  app.replaceChildren(renderLoadingElement("Loading page data"));

  try {
    const runtime = createRuntime();
    const tree = activePageFactory(runtime);
    const element = await renderVNode(tree);
    element.appendChild(renderDebugButton());
    if (debugOpen) {
      element.appendChild(renderDebugPanel());
    }
    app.replaceChildren(element);
  } catch (error) {
    await useFallbackOrRenderError(error instanceof Error ? error.message : String(error));
  }
}

async function useFallbackOrRenderError(reason: string): Promise<void> {
  if (activePrepare?.ok && activePrepare.generated.fallbackCode && !runtimeFallbackReason) {
    try {
      runtimeFallbackReason = reason;
      activePageFactory = compilePageFactory(activePrepare.generated.fallbackCode);
      await renderPage();
      return;
    } catch (fallbackError) {
      renderRuntimeError(fallbackError instanceof Error ? fallbackError.message : String(fallbackError));
      return;
    }
  }
  renderRuntimeError(reason);
}

function createRuntime() {
  const runtime = {
    ui: {
      page(input: Omit<PageNode, "kind">): PageNode {
        return { kind: "page", ...input };
      },
      toolbar(input: Omit<ToolbarNode, "kind">): ToolbarNode {
        return { kind: "toolbar", ...input };
      },
      select(input: Omit<SelectNode, "kind">): SelectNode {
        return { kind: "select", ...input };
      },
      button(input: Omit<ButtonNode, "kind">): ButtonNode {
        return { kind: "button", ...input };
      },
      table(input: Omit<TableNode, "kind">): TableNode {
        return { kind: "table", ...input };
      }
    },
    api: {
      query(apiId: string, params: Record<string, unknown>): QueryDescriptor {
        const descriptor: QueryDescriptor = { kind: "query", apiId, params };
        const promise = () => callApi(apiId, resolveParams(params));
        descriptor.then = (onfulfilled, onrejected) => promise().then(onfulfilled, onrejected);
        descriptor.catch = (onrejected) => promise().catch(onrejected);
        descriptor.finally = (onfinally) => promise().finally(onfinally);
        return descriptor;
      },
      mutate(apiId: string, params: Record<string, unknown>, body?: unknown): Promise<unknown> {
        return callApi(apiId, params, body);
      }
    },
    router: {
      push(path: string): void {
        window.parent.postMessage({
          source: "ai-browser-sandbox",
          type: "NAVIGATE",
          path
        }, "*");
      }
    },
    state,
    route: activePrepare?.ok ? { params: {}, ...activePrepare.route } : { params: {} }
  };
  return Object.assign(runtime, { runtime });
}

async function renderVNode(node: VNode): Promise<HTMLElement> {
  if (!node || typeof node !== "object") {
    return renderErrorElement("Generated page returned an invalid UI node");
  }

  if (node.kind === "page") {
    const page = document.createElement("main");
    page.className = "ai-page";

    const header = document.createElement("header");
    header.className = "ai-header";
    const title = document.createElement("h1");
    title.textContent = node.title;
    header.appendChild(title);

    if (node.subtitle) {
      const subtitle = document.createElement("p");
      subtitle.textContent = node.subtitle;
      header.appendChild(subtitle);
    }

    page.appendChild(header);
    for (const child of node.children) {
      page.appendChild(await renderVNode(child));
    }
    return page;
  }

  if (node.kind === "toolbar") {
    const toolbar = document.createElement("section");
    toolbar.className = "ai-toolbar";
    for (const child of normalizeVNodeChildren(node.children)) {
      toolbar.appendChild(await renderVNode(child));
    }
    return toolbar;
  }

  if (node.kind === "select") {
    const label = document.createElement("label");
    label.className = "ai-field";

    const text = document.createElement("span");
    text.textContent = node.label;

    const select = document.createElement("select");
    for (const option of node.options) {
      const element = document.createElement("option");
      element.value = option.value;
      element.textContent = option.label;
      select.appendChild(element);
    }
    select.value = String(getBoundValue(node.bind) ?? "");
    select.addEventListener("change", () => {
      setBoundValue(node.bind, select.value);
      void renderPage();
    });

    label.append(text, select);
    return label;
  }

  if (node.kind === "button") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = node.variant === "primary" ? "ai-button ai-button-primary" : "ai-button";
    button.textContent = node.label;
    button.addEventListener("click", async () => {
      await node.onClick();
    });
    return button;
  }

  if (node.kind === "table") {
    return renderTable(node);
  }

  return renderErrorElement("Unknown component");
}

function normalizeVNodeChildren(children: unknown): VNode[] {
  if (Array.isArray(children)) {
    return children.filter((child): child is VNode => Boolean(child) && typeof child === "object");
  }
  if (children && typeof children === "object") {
    return [children as VNode];
  }
  return [];
}

async function renderTable(node: TableNode): Promise<HTMLElement> {
  const wrapper = document.createElement("section");
  wrapper.className = "ai-table-wrap";

  const data = await loadQuery(node.source);
  const items = normalizeTableItems(data);

  if (items.length === 0) {
    wrapper.appendChild(renderEmptyElement(node.emptyText ?? "\u6682\u65e0\u6570\u636e"));
    return wrapper;
  }

  const table = document.createElement("table");
  table.className = "ai-table";

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  for (const column of node.columns) {
    const th = document.createElement("th");
    th.textContent = column.title;
    headerRow.appendChild(th);
  }
  if (node.rowActions?.length) {
    const th = document.createElement("th");
    th.textContent = "\u64cd\u4f5c";
    headerRow.appendChild(th);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (const row of items) {
    const tr = document.createElement("tr");
    for (const column of node.columns) {
      const td = document.createElement("td");
      td.appendChild(formatValue(row[column.key], column.format));
      tr.appendChild(td);
    }

    if (node.rowActions?.length) {
      const td = document.createElement("td");
      td.className = "ai-actions";
      for (const action of node.rowActions) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = action.dangerous ? "ai-button ai-button-danger" : "ai-button";
        button.textContent = action.label;
        button.addEventListener("click", async () => {
          if (action.confirm && !confirm(action.confirm)) {
            return;
          }
          await action.onClick(row);
          await renderPage();
        });
        td.appendChild(button);
      }
      tr.appendChild(td);
    }

    tbody.appendChild(tr);
  }

  table.appendChild(tbody);
  wrapper.appendChild(table);
  return wrapper;
}

function isRowActionVisible(action: NonNullable<TableNode["rowActions"]>[number], row: Record<string, unknown>): boolean {
  const visibleWhen = action.visibleWhen;
  if (!visibleWhen) {
    return true;
  }
  const value = row[visibleWhen.field];
  if (Object.prototype.hasOwnProperty.call(visibleWhen, "equals") && value !== visibleWhen.equals) {
    return false;
  }
  if (Object.prototype.hasOwnProperty.call(visibleWhen, "notEquals") && value === visibleWhen.notEquals) {
    return false;
  }
  return true;
}

function normalizeTableItems(data: unknown): Array<Record<string, unknown>> {
  if (data && typeof data === "object" && Array.isArray((data as { items?: unknown }).items)) {
    return (data as { items: Array<Record<string, unknown>> }).items.filter((item) => item && typeof item === "object");
  }
  if (data && typeof data === "object") {
    return Object.entries(data as Record<string, unknown>).map(([key, value]) => ({
      key,
      label: key,
      value
    }));
  }
  return [];
}

async function loadQuery(source: QueryDescriptor): Promise<unknown> {
  return callApi(source.apiId, resolveParams(source.params));
}

function resolveParams(params: Record<string, unknown>): Record<string, unknown> {
  const resolved: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" && value.startsWith("$")) {
      resolved[key] = getBoundValue(value.slice(1));
    } else {
      resolved[key] = value;
    }
  }
  return resolved;
}

function getBoundValue(path: string): unknown {
  return path.split(".").reduce<unknown>((current, key) => {
    if (!current || typeof current !== "object") {
      return undefined;
    }
    return (current as Record<string, unknown>)[key];
  }, state);
}

function setBoundValue(path: string, value: unknown): void {
  const parts = path.split(".");
  let current: Record<string, unknown> = state as unknown as Record<string, unknown>;
  for (const part of parts.slice(0, -1)) {
    if (!current[part] || typeof current[part] !== "object") {
      current[part] = {};
    }
    current = current[part] as Record<string, unknown>;
  }
  current[parts[parts.length - 1]] = value;
}

function callApi(apiId: string, params: Record<string, unknown>, body?: unknown): Promise<unknown> {
  const requestId = crypto.randomUUID();
  const startedAt = performance.now();
  const log: ApiLog = {
    id: requestId,
    apiId,
    params,
    status: "pending",
    startedAt: new Date().toISOString()
  };
  apiLogs.unshift(log);
  apiLogs.splice(20);

  window.parent.postMessage({
    source: "ai-browser-sandbox",
    type: "API_CALL",
    requestId,
    apiId,
    params,
    body
  }, "*");

  return new Promise((resolve, reject) => {
    pendingApiCalls.set(requestId, (response) => {
      log.durationMs = Math.round(performance.now() - startedAt);
      if (response.ok) {
        log.status = "success";
        log.responsePreview = preview(response.data);
        resolve(response.data);
      } else {
        log.status = "error";
        log.responsePreview = response.reason;
        reject(new Error(response.reason));
      }
    });
  });
}

function preview(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.slice(0, 3);
  }
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return Object.fromEntries(Object.entries(object).slice(0, 8));
  }
  return value;
}

function renderDebugButton(): HTMLElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ai-debug-button";
  button.textContent = debugOpen ? "Close debug" : "Debug";
  button.addEventListener("click", () => {
    debugOpen = !debugOpen;
    void renderPage();
  });
  return button;
}

function renderDebugPanel(): HTMLElement {
  const panel = document.createElement("aside");
  panel.className = "ai-debug-panel";

  if (!activePrepare?.ok) {
    panel.appendChild(renderDebugSection("Status", activePrepare));
    return panel;
  }

  panel.append(
    renderDebugActions(),
    renderDebugSection("Runtime", {
      cacheHit: activePrepare.cacheHit,
      modelProvider: activePrepare.modelProvider,
      runtimeFallbackReason,
      route: activePrepare.route.path,
      pageType: activePrepare.route.pageType,
      usedApis: activePrepare.generated.usedApis,
      usedRuntimeApis: activePrepare.generated.usedRuntimeApis
    }),
    renderDebugSection("API logs", apiLogs),
    renderDebugSection("Model input", activePrepare.modelInput),
    renderDebugSection("Route", activePrepare.route),
    renderDebugSection("Manifest", activePrepare.manifest),
    renderDebugSection("Generated code", activePrepare.generated.code)
  );

  return panel;
}

function renderDebugActions(): HTMLElement {
  const actions = document.createElement("div");
  actions.className = "ai-debug-actions";

  const regenerate = document.createElement("button");
  regenerate.type = "button";
  regenerate.className = "ai-button ai-button-primary";
  regenerate.textContent = "\u6e05\u7406\u7f13\u5b58";
  regenerate.addEventListener("click", () => {
    window.parent.postMessage({
      source: "ai-browser-sandbox",
      type: "REGENERATE"
    }, "*");
    renderProgress("\u6b63\u5728\u6e05\u7406\u5f53\u524d\u57df\u540d\u4e0b\u7684\u5168\u90e8\u751f\u6210\u7f13\u5b58\uff0c\u5e76\u91cd\u65b0\u8c03\u7528\u6a21\u578b...");
  });

  actions.appendChild(regenerate);
  return actions;
}

function renderDebugSection(title: string, value: unknown): HTMLElement {
  const details = document.createElement("details");
  details.className = "ai-debug-section";
  if (title === "Runtime" || title === "API logs") {
    details.open = true;
  }

  const summary = document.createElement("summary");
  summary.textContent = title;

  const pre = document.createElement("pre");
  pre.textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2);

  details.append(summary, pre);
  return details;
}

function formatValue(value: unknown, format?: "currency" | "datetime" | "status"): HTMLElement {
  if (format === "status") {
    const badge = document.createElement("span");
    badge.className = `ai-badge ai-badge-${String(value)}`;
    badge.textContent = statusLabel(String(value));
    return badge;
  }

  const span = document.createElement("span");
  if (format === "currency" && typeof value !== "undefined") {
    span.textContent = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(Number(value));
  } else if (format === "datetime" && typeof value === "string") {
    span.textContent = new Intl.DateTimeFormat("zh-CN", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(new Date(value));
  } else {
    span.textContent = value == null ? "" : String(value);
  }
  return span;
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    pending: "\u5f85\u652f\u4ed8",
    paid: "\u5df2\u652f\u4ed8",
    shipped: "\u5df2\u53d1\u8d27"
  };
  return labels[status] ?? status;
}

function renderLoading(message: string): void {
  app.replaceChildren(renderLoadingElement(message));
}

function renderLoadingElement(message: string): HTMLElement {
  const element = document.createElement("div");
  element.className = "ai-center";
  element.textContent = message;
  return element;
}

function renderError(message: string): void {
  app.replaceChildren(renderErrorElement(message));
}

function renderRuntimeError(message: string): void {
  const wrapper = document.createElement("main");
  wrapper.className = "ai-page";
  wrapper.appendChild(renderErrorElement(message));
  wrapper.appendChild(renderDebugButton());
  if (activePrepare?.ok) {
    wrapper.appendChild(renderDebugPanel());
  }
  app.replaceChildren(wrapper);
}

function renderErrorElement(message: string): HTMLElement {
  const element = document.createElement("div");
  element.className = "ai-error";
  element.textContent = message;
  return element;
}

function renderEmptyElement(message: string): HTMLElement {
  const element = document.createElement("div");
  element.className = "ai-empty";
  element.textContent = message;
  return element;
}

function installStyles(): void {
  const style = document.createElement("style");
  style.textContent = `
    :root {
      color-scheme: light;
      font-family: Inter, "Segoe UI", Arial, sans-serif;
      background: #f6f7f9;
      color: #182033;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      background: #f6f7f9;
    }

    .ai-page {
      min-height: 100vh;
      padding: 28px;
    }

    .ai-header {
      margin-bottom: 18px;
    }

    .ai-header h1 {
      margin: 0;
      font-size: 24px;
      line-height: 1.25;
      font-weight: 650;
    }

    .ai-header p {
      margin: 6px 0 0;
      color: #5b6475;
      font-size: 14px;
    }

    .ai-toolbar {
      display: flex;
      align-items: end;
      gap: 12px;
      margin-bottom: 14px;
      padding: 12px;
      background: #ffffff;
      border: 1px solid #d9e0ea;
      border-radius: 8px;
    }

    .ai-field {
      display: grid;
      gap: 6px;
      min-width: 180px;
      font-size: 13px;
      color: #475064;
    }

    .ai-field select {
      height: 34px;
      border: 1px solid #c7d0dd;
      border-radius: 6px;
      padding: 0 10px;
      background: #ffffff;
      color: #172033;
    }

    .ai-table-wrap {
      overflow: auto;
      background: #ffffff;
      border: 1px solid #d9e0ea;
      border-radius: 8px;
    }

    .ai-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 14px;
    }

    .ai-table th,
    .ai-table td {
      height: 44px;
      padding: 0 14px;
      border-bottom: 1px solid #e8edf3;
      text-align: left;
      white-space: nowrap;
    }

    .ai-table th {
      color: #536071;
      font-size: 12px;
      font-weight: 650;
      background: #f9fafc;
    }

    .ai-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .ai-button {
      height: 30px;
      border: 1px solid #c8d2df;
      border-radius: 6px;
      padding: 0 10px;
      color: #1d4ed8;
      background: #ffffff;
      cursor: pointer;
    }

    .ai-button-danger {
      color: #b42318;
      border-color: #f0b8b2;
    }

    .ai-button-primary {
      color: #ffffff;
      border-color: #1d4ed8;
      background: #1d4ed8;
    }

    .ai-badge {
      display: inline-flex;
      align-items: center;
      height: 24px;
      border-radius: 999px;
      padding: 0 9px;
      font-size: 12px;
      font-weight: 600;
      background: #eef2f7;
      color: #465365;
    }

    .ai-badge-pending {
      background: #fff3d6;
      color: #8a5600;
    }

    .ai-badge-paid {
      background: #dcfce7;
      color: #166534;
    }

    .ai-badge-shipped {
      background: #dbeafe;
      color: #1d4ed8;
    }

    .ai-center,
    .ai-empty,
    .ai-error {
      display: grid;
      place-items: center;
      min-height: 180px;
      margin: 28px;
      border: 1px solid #d9e0ea;
      border-radius: 8px;
      background: #ffffff;
      color: #526071;
      font-size: 14px;
    }

    .ai-error {
      color: #b42318;
      border-color: #f0b8b2;
      background: #fff8f7;
    }

    .ai-progress-page {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 28px;
      background: #f6f7f9;
    }

    .ai-progress-card {
      width: min(560px, calc(100vw - 32px));
      border: 1px solid #d9e0ea;
      border-radius: 8px;
      background: #ffffff;
      padding: 22px;
      box-shadow: 0 12px 36px rgba(15, 23, 42, 0.08);
    }

    .ai-progress-card h1 {
      margin: 0;
      font-size: 20px;
      line-height: 1.3;
    }

    .ai-progress-card p {
      margin: 10px 0 0;
      color: #475064;
      font-size: 14px;
      line-height: 1.6;
    }

    .ai-progress-meta {
      margin-top: 12px;
      color: #6b7280;
      font-size: 12px;
    }

    .ai-progress-bar {
      position: relative;
      overflow: hidden;
      height: 6px;
      margin-top: 16px;
      border-radius: 999px;
      background: #e8edf3;
    }

    .ai-progress-bar span {
      position: absolute;
      inset: 0 auto 0 0;
      width: 36%;
      border-radius: inherit;
      background: #2563eb;
      animation: ai-progress 1.2s ease-in-out infinite;
    }

    @keyframes ai-progress {
      0% {
        transform: translateX(-110%);
      }
      100% {
        transform: translateX(320%);
      }
    }

    .ai-debug-button {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 20;
      height: 34px;
      border: 1px solid #aab7c7;
      border-radius: 8px;
      padding: 0 12px;
      background: #172033;
      color: #ffffff;
      cursor: pointer;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.18);
    }

    .ai-debug-panel {
      position: fixed;
      top: 16px;
      right: 16px;
      bottom: 64px;
      z-index: 19;
      width: min(560px, calc(100vw - 32px));
      overflow: auto;
      border: 1px solid #c8d2df;
      border-radius: 8px;
      background: #ffffff;
      box-shadow: 0 18px 50px rgba(15, 23, 42, 0.18);
      padding: 12px;
    }

    .ai-debug-section {
      border-bottom: 1px solid #e8edf3;
      padding: 8px 0;
    }

    .ai-debug-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding-bottom: 10px;
      border-bottom: 1px solid #e8edf3;
      margin-bottom: 2px;
    }

    .ai-debug-section:last-child {
      border-bottom: 0;
    }

    .ai-debug-section summary {
      cursor: pointer;
      font-size: 13px;
      font-weight: 650;
      color: #172033;
    }

    .ai-debug-section pre {
      max-height: 360px;
      overflow: auto;
      margin: 8px 0 0;
      border-radius: 6px;
      padding: 10px;
      background: #0f172a;
      color: #dbeafe;
      font-size: 12px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
    }
  `;
  document.head.appendChild(style);
}
