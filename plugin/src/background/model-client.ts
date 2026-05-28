import type { AiBrowserManifest, AiRoute, GeneratedModule, ModelInput, ModelProvider } from "../shared/types";

const RUNTIME_VERSION = "1.0";
const DEFAULT_DEEPSEEK_MODEL = "deepseek-v4-flash";
const DEEPSEEK_ENDPOINT = "https://api.deepseek.com/chat/completions";
const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
const DEFAULT_OPENAI_ENDPOINT = "https://api.openai.com/v1/chat/completions";
const DEFAULT_QWEN_MODEL = "qwen-plus";
const DEFAULT_QWEN_ENDPOINT = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";

type ModelSettings = {
  provider?: ModelProvider;
  deepseek?: {
    apiKey?: string;
    model?: string;
  };
  openai?: {
    endpoint?: string;
    apiKey?: string;
    model?: string;
  };
  qwen?: {
    endpoint?: string;
    apiKey?: string;
    model?: string;
  };
};

type LegacyDeepSeekSettings = {
  enabled?: boolean;
  apiKey?: string;
  model?: string;
};

type GenerationResult = {
  generated: GeneratedModule;
  modelInput: ModelInput;
  provider: ModelProvider;
};

export async function generateRestrictedFrontendCode(
  manifest: AiBrowserManifest,
  route: AiRoute
): Promise<GenerationResult> {
  const modelInput = buildModelInput(manifest, route);
  const settings = await loadModelSettings();
  const deepseek = settings.deepseek;
  const openai = settings.openai;
  const qwen = settings.qwen;
  if (settings.provider === "deepseek") {
    if (!deepseek?.apiKey) {
      throw new Error("DeepSeek API Key is required when DeepSeek is selected");
    }
    const generated = await generateWithChatCompletions(modelInput, {
      endpoint: DEEPSEEK_ENDPOINT,
      apiKey: deepseek.apiKey,
      model: deepseek.model || DEFAULT_DEEPSEEK_MODEL,
      providerName: "DeepSeek"
    });
    validateRestrictedCode(generated.code);
    return { generated, modelInput, provider: "deepseek" };
  }

  if (settings.provider === "qwen") {
    if (!qwen?.apiKey) {
      throw new Error("千问 API Key is required when 千问 is selected");
    }
    const generated = await generateWithChatCompletions(modelInput, {
      endpoint: qwen.endpoint || DEFAULT_QWEN_ENDPOINT,
      apiKey: qwen.apiKey,
      model: qwen.model || DEFAULT_QWEN_MODEL,
      providerName: "千问"
    });
    validateRestrictedCode(generated.code);
    return { generated, modelInput, provider: "qwen" };
  }

  if (!openai?.apiKey) {
    throw new Error("OpenAI API Key is required when OpenAI is selected");
  }
  const generated = await generateWithChatCompletions(modelInput, {
    endpoint: openai.endpoint || DEFAULT_OPENAI_ENDPOINT,
    apiKey: openai.apiKey,
    model: openai.model || DEFAULT_OPENAI_MODEL,
    providerName: "OpenAI"
  });
  validateRestrictedCode(generated.code);
  return { generated, modelInput, provider: "openai" };
}

export function validateGeneratedModule(generated: GeneratedModule, manifest: AiBrowserManifest, route: AiRoute): void {
  if (generated.type !== "restricted_frontend_module") {
    throw new Error("Generated module has invalid type");
  }
  if (generated.runtimeVersion !== RUNTIME_VERSION) {
    throw new Error("Generated module runtime version mismatch");
  }
  if (generated.route !== route.path) {
    throw new Error("Generated module route mismatch");
  }
  for (const apiId of generated.usedApis) {
    if (!manifest.apis[apiId]) {
      throw new Error(`Generated module uses unknown API: ${apiId}`);
    }
  }
  for (const apiId of route.apis) {
    if (!generated.usedApis.includes(apiId)) {
      throw new Error(`Generated module omitted route API: ${apiId}`);
    }
  }
  validateRestrictedCode(generated.code);
}

export function validateRestrictedCode(code: string): void {
  if (!/function\s+Page\s*\(\s*runtime\s*\)/.test(code)) {
    throw new Error("Generated module must declare exactly: function Page(runtime)");
  }

  const forbidden = [
    "fetch(",
    "XMLHttpRequest",
    "document.",
    "window.",
    "eval(",
    "Function(",
    "import(",
    "React",
    "createElement",
    "jsx",
    "useState",
    "useEffect",
    "<div",
    "<span",
    "<table",
    "</"
  ];
  for (const token of forbidden) {
    if (code.includes(token)) {
      throw new Error(`Generated module contains forbidden token: ${token}`);
    }
  }
}

export function buildModelInput(manifest: AiBrowserManifest, route: AiRoute): ModelInput {
  return {
    task: "generate_restricted_frontend_code",
    runtimeVersion: RUNTIME_VERSION,
    currentRoute: route.path,
    site: manifest.site,
    route,
    apis: Object.fromEntries(route.apis.map((apiId) => [apiId, manifest.apis[apiId]])),
    theme: manifest.theme,
    constraints: {
      allowedRuntimeApis: [
        "ui.page",
        "ui.toolbar",
        "ui.select",
        "ui.button",
        "ui.table",
        "api.query",
        "api.mutate",
        "router.push"
      ],
      forbidden: ["fetch", "XMLHttpRequest", "document", "window", "eval", "Function", "import", "React", "JSX"],
      mustHandle: ["loading", "empty", "error", "dangerous action confirmation"]
    }
  };
}

export async function getConfiguredModelProvider(): Promise<{ provider: ModelProvider; model: string }> {
  const settings = await loadModelSettings();
  if (settings.provider === "deepseek") {
    return { provider: "deepseek", model: settings.deepseek?.model || DEFAULT_DEEPSEEK_MODEL };
  }
  if (settings.provider === "qwen") {
    return { provider: "qwen", model: settings.qwen?.model || DEFAULT_QWEN_MODEL };
  }
  return { provider: "openai", model: settings.openai?.model || DEFAULT_OPENAI_MODEL };
}

async function loadModelSettings(): Promise<ModelSettings> {
  const result = await chrome.storage.local.get(["modelSettings", "deepseekSettings"]);
  const modelSettings = result.modelSettings as ModelSettings | undefined;
  if (modelSettings) {
    return {
      provider: normalizeProvider(modelSettings.provider),
      deepseek: modelSettings.deepseek,
      openai: modelSettings.openai,
      qwen: modelSettings.qwen
    };
  }

  const legacy = (result.deepseekSettings ?? {}) as LegacyDeepSeekSettings;
  if (legacy.enabled) {
    return {
      provider: "deepseek",
      deepseek: {
        apiKey: legacy.apiKey,
        model: legacy.model
      }
    };
  }
  return { provider: "openai" };
}

function normalizeProvider(provider: ModelSettings["provider"]): ModelProvider {
  if (provider === "deepseek") {
    return "deepseek";
  }
  if (provider === "qwen") {
    return "qwen";
  }
  return "openai";
}

type ChatCompletionConfig = {
  endpoint: string;
  apiKey: string;
  model: string;
  providerName: string;
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: { content?: string };
    delta?: { content?: string };
  }>;
};

function normalizeChatCompletionsEndpoint(endpoint: string): string {
  const trimmed = endpoint.trim().replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) {
    return trimmed;
  }
  if (trimmed.endsWith("/v1") || trimmed.endsWith("/compatible-mode/v1")) {
    return `${trimmed}/chat/completions`;
  }
  return trimmed;
}

async function generateWithChatCompletions(modelInput: ModelInput, config: ChatCompletionConfig): Promise<GeneratedModule> {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 45000);
  const response = await fetch(normalizeChatCompletionsEndpoint(config.endpoint), {
    method: "POST",
    signal: controller.signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        {
          role: "system",
          content: [
            "You generate restricted frontend modules for a browser extension sandbox.",
            "Return only a valid JSON object.",
            "The JSON object must contain: type, runtimeVersion, route, code, usedApis, usedRuntimeApis, assumptions.",
            "The code value must be a single JavaScript function named Page: function Page(runtime) { ... }.",
            "The function signature must be exactly: function Page(runtime).",
            "Inside the function, use: const { ui, api, router } = runtime.",
            "The function may only use runtime.ui, runtime.api, runtime.router, plain JavaScript expressions, and function callbacks.",
            "Do not use React, JSX, HTML strings, fetch, XMLHttpRequest, document, window, eval, Function, import, localStorage, or external libraries.",
            "Do not return React elements. Do not call React.createElement. Do not use angle-bracket JSX syntax.",
            "The function must return runtime UI nodes, for example ui.page({ title: route title from input, children: [ui.table(...)] }).",
            "Every ui.page(...) and ui.toolbar(...) call must include children as an array, even when empty: children: [].",
            "Never set children to a single object, null, undefined, or omit children on page and toolbar nodes.",
            "API calls must use api.query(apiId, params) or api.mutate(apiId, params).",
            "Treat api.query(...) as an async table source descriptor, not as actual response data.",
            "Never read fields from api.query(...) results directly, such as api.query(...).items, api.query(...)[0], or api.query(...).status.",
            "For list pages, render data through ui.table only. Define columns by field names, for example { key: \"status\", title: \"状态\", format: \"status\" }.",
            "For filters, use ui.select({ bind: \"filters.status\", ... }) and pass { status: \"$filters.status\" } to api.query. Do not read runtime.route.params.status for list filters.",
            "For row actions, only read fields that exist directly on the row, such as row.id or row.status. Do not read nested fields such as row.order.status unless the API schema explicitly defines that nested object.",
            "Use optional chaining or simple fallback values when reading optional runtime fields.",
            "For tables, do not call api.query(...).then(...). Use ui.table({ source: api.query(apiId, params), columns: [...] }).",
            "For non-GET APIs available on list routes, prefer rendering them as ui.table rowActions when the API path contains a row identifier such as {id}.",
            "If an API includes action metadata, use action.label as the button label, action.confirm as the confirmation text, and row[action.visibleWhen.field] checks when needed.",
            "For row action mutations, call api.mutate(apiId, path params from the row such as { id: row.id }).",
            "All user-facing page titles, labels, button text, table headers, empty text, and confirmation text must be Chinese.",
            "Use only APIs present in the input. If an API is dangerous, generated UI must include a confirm message."
          ].join("\n")
        },
        {
          role: "user",
          content: [
            "Generate a restricted frontend module for this route.",
            "The response must be JSON, not markdown.",
            JSON.stringify(modelInput, null, 2)
          ].join("\n\n")
        }
      ],
      response_format: { type: "json_object" },
      temperature: 0.2,
      stream: false
    })
  }).finally(() => globalThis.clearTimeout(timeoutId));

  if (!response.ok) {
    throw new Error(`${config.providerName} request failed: ${response.status} ${await response.text()}`);
  }

  const data = parseChatCompletionResponse(await response.text());
  const content = extractChatCompletionContent(data);
  if (!content) {
    throw new Error(`${config.providerName} response did not include message content`);
  }

  const parsed = JSON.parse(content) as GeneratedModule;
  return normalizeGeneratedModule(parsed, modelInput.currentRoute);
}

function parseChatCompletionResponse(text: string): ChatCompletionResponse {
  const trimmed = text.trim();
  if (!trimmed.startsWith("data:")) {
    return JSON.parse(trimmed) as ChatCompletionResponse;
  }

  const chunks = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter((line) => line && line !== "[DONE]")
    .map((line) => JSON.parse(line) as ChatCompletionResponse);

  return {
    choices: [
      {
        message: {
          content: chunks.map((chunk) => chunk.choices?.[0]?.delta?.content ?? chunk.choices?.[0]?.message?.content ?? "").join("")
        }
      }
    ]
  };
}

function extractChatCompletionContent(data: ChatCompletionResponse): string | undefined {
  return data.choices?.[0]?.message?.content ?? data.choices?.map((choice) => choice.delta?.content ?? "").join("");
}

function normalizeGeneratedModule(generated: GeneratedModule, routePath: string): GeneratedModule {
  return {
    type: "restricted_frontend_module",
    runtimeVersion: RUNTIME_VERSION,
    route: routePath,
    code: generated.code,
    fallbackCode: generated.fallbackCode,
    usedApis: Array.isArray(generated.usedApis) ? generated.usedApis : [],
    usedRuntimeApis: Array.isArray(generated.usedRuntimeApis) ? generated.usedRuntimeApis : [],
    assumptions: Array.isArray(generated.assumptions) ? generated.assumptions : []
  };
}
