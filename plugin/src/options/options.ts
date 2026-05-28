type ModelProvider = "deepseek" | "openai" | "qwen";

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

const DEFAULT_DEEPSEEK_MODEL = "deepseek-v4-flash";
const DEFAULT_OPENAI_ENDPOINT = "https://api.openai.com/v1/chat/completions";
const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
const DEFAULT_QWEN_ENDPOINT = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";
const DEFAULT_QWEN_MODEL = "qwen-plus";

const provider = getInput("provider") as HTMLSelectElement;
const deepseekApiKey = getInput("deepseekApiKey") as HTMLInputElement;
const deepseekModel = getInput("deepseekModel") as HTMLInputElement;
const openaiEndpoint = getInput("openaiEndpoint") as HTMLInputElement;
const openaiApiKey = getInput("openaiApiKey") as HTMLInputElement;
const openaiModel = getInput("openaiModel") as HTMLInputElement;
const qwenEndpoint = getInput("qwenEndpoint") as HTMLInputElement;
const qwenApiKey = getInput("qwenApiKey") as HTMLInputElement;
const qwenModel = getInput("qwenModel") as HTMLInputElement;
const save = getInput("save") as HTMLButtonElement;
const clearCache = getInput("clearCache") as HTMLButtonElement;
const statusMessage = getInput("status");

installStyles();
void loadSettings();

save.addEventListener("click", () => {
  void saveSettings();
});

clearCache.addEventListener("click", () => {
  void clearGeneratedCache();
});

function getInput(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing #${id}`);
  }
  return element;
}

async function loadSettings(): Promise<void> {
  const result = await chrome.storage.local.get(["modelSettings", "deepseekSettings"]);
  const legacy = (result.deepseekSettings ?? {}) as LegacyDeepSeekSettings;
  const settings = (result.modelSettings ?? {}) as ModelSettings;
  provider.value = settings.provider ?? (legacy.enabled ? "deepseek" : "openai");
  deepseekApiKey.value = settings.deepseek?.apiKey ?? legacy.apiKey ?? "";
  deepseekModel.value = settings.deepseek?.model ?? legacy.model ?? DEFAULT_DEEPSEEK_MODEL;
  openaiEndpoint.value = settings.openai?.endpoint ?? DEFAULT_OPENAI_ENDPOINT;
  openaiApiKey.value = settings.openai?.apiKey ?? "";
  openaiModel.value = settings.openai?.model ?? DEFAULT_OPENAI_MODEL;
  qwenEndpoint.value = settings.qwen?.endpoint ?? DEFAULT_QWEN_ENDPOINT;
  qwenApiKey.value = settings.qwen?.apiKey ?? "";
  qwenModel.value = settings.qwen?.model ?? DEFAULT_QWEN_MODEL;
}

async function saveSettings(): Promise<void> {
  const selectedProvider = normalizeProvider(provider.value);
  const settings: ModelSettings = {
    provider: selectedProvider,
    deepseek: {
      apiKey: deepseekApiKey.value.trim(),
      model: deepseekModel.value.trim() || DEFAULT_DEEPSEEK_MODEL
    },
    openai: {
      endpoint: openaiEndpoint.value.trim() || DEFAULT_OPENAI_ENDPOINT,
      apiKey: openaiApiKey.value.trim(),
      model: openaiModel.value.trim() || DEFAULT_OPENAI_MODEL
    },
    qwen: {
      endpoint: qwenEndpoint.value.trim() || DEFAULT_QWEN_ENDPOINT,
      apiKey: qwenApiKey.value.trim(),
      model: qwenModel.value.trim() || DEFAULT_QWEN_MODEL
    }
  };
  await chrome.storage.local.set({ modelSettings: settings });
  await chrome.storage.local.set({
    deepseekSettings: {
      enabled: selectedProvider === "deepseek",
      apiKey: settings.deepseek?.apiKey,
      model: settings.deepseek?.model
    }
  });
  setStatus(`已保存，当前使用：${getProviderLabel(selectedProvider)}。刷新目标页面后会使用新的模型配置。`);
}

async function clearGeneratedCache(): Promise<void> {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((key) => key.startsWith("generated:"));
  if (keys.length > 0) {
    await chrome.storage.local.remove(keys);
  }
  setStatus(`已清空 ${keys.length} 条生成缓存。`);
}

function normalizeProvider(value: string): ModelProvider {
  if (value === "deepseek") {
    return "deepseek";
  }
  if (value === "qwen") {
    return "qwen";
  }
  return "openai";
}

function getProviderLabel(value: ModelProvider): string {
  if (value === "deepseek") {
    return "DeepSeek";
  }
  if (value === "qwen") {
    return "千问";
  }
  return "OpenAI";
}

function setStatus(message: string): void {
  statusMessage.textContent = message;
  window.setTimeout(() => {
    statusMessage.textContent = "";
  }, 4000);
}

function installStyles(): void {
  const style = document.createElement("style");
  style.textContent = `
    :root {
      font-family: Inter, "Segoe UI", Arial, sans-serif;
      background: #f6f7f9;
      color: #172033;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      background: #f6f7f9;
    }

    .options {
      width: min(760px, calc(100vw - 32px));
      margin: 48px auto;
      border: 1px solid #d9e0ea;
      border-radius: 8px;
      background: #ffffff;
      padding: 24px;
    }

    h1 {
      margin: 0;
      font-size: 24px;
    }

    h2 {
      margin: 0;
      font-size: 16px;
      color: #172033;
    }

    p {
      margin: 8px 0 0;
      color: #5b6475;
    }

    .panel {
      margin-top: 22px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 16px;
      background: #fbfcfe;
    }

    .field {
      display: grid;
      gap: 7px;
      margin-top: 18px;
      font-size: 13px;
      color: #475064;
    }

    input[type="text"],
    input[type="password"],
    select {
      height: 36px;
      border: 1px solid #c7d0dd;
      border-radius: 6px;
      padding: 0 10px;
      background: #ffffff;
      color: #172033;
    }

    .hint {
      color: #64748b;
      line-height: 1.4;
    }

    .actions {
      display: flex;
      gap: 10px;
      margin-top: 22px;
    }

    button {
      height: 34px;
      border: 1px solid #c7d0dd;
      border-radius: 6px;
      padding: 0 12px;
      background: #ffffff;
      color: #172033;
      cursor: pointer;
    }

    #save {
      border-color: #1d4ed8;
      background: #1d4ed8;
      color: #ffffff;
    }

    .status {
      min-height: 20px;
      color: #166534;
    }
  `;
  document.head.appendChild(style);
}
