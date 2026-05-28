export type AiBrowserManifest = {
  version: string;
  apiBase: string;
  site: {
    name: string;
    description?: string;
  };
  auth?: {
    type: "cookie" | "bearer" | "none";
  };
  theme?: {
    mode?: "light" | "dark";
    primaryColor?: string;
    density?: "compact" | "comfortable";
  };
  routes: AiRoute[];
  apis: Record<string, AiApiSpec>;
};

export type AiRoute = {
  path: string;
  title: string;
  pageType: string;
  entity: string;
  intent: string;
  apis: string[];
  features?: string[];
  params?: Record<string, string>;
};

export type AiApiSpec = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  description?: string;
  params?: Record<string, unknown>;
  response?: unknown;
  dangerous?: boolean;
  confirmRequired?: boolean;
};

export type GeneratedModule = {
  type: "restricted_frontend_module";
  runtimeVersion: string;
  route: string;
  code: string;
  fallbackCode?: string;
  usedApis: string[];
  usedRuntimeApis: string[];
  assumptions: string[];
};

export type ModelProvider = "deepseek" | "openai" | "qwen";

export type ModelInput = {
  task: "generate_restricted_frontend_code";
  runtimeVersion: string;
  currentRoute: string;
  site: AiBrowserManifest["site"];
  route: AiRoute;
  apis: Record<string, AiApiSpec>;
  theme?: AiBrowserManifest["theme"];
  constraints: {
    allowedRuntimeApis: string[];
    forbidden: string[];
    mustHandle: string[];
  };
};

export type BackgroundRequest =
  | { type: "AI_BROWSER_PREPARE"; origin: string; pathname: string }
  | { type: "AI_BROWSER_CLEAR_ORIGIN_CACHE"; origin: string }
  | { type: "AI_BROWSER_API_CALL"; origin: string; apiId: string; params?: Record<string, unknown>; body?: unknown };

export type PrepareResponse = {
  ok: true;
  manifest: AiBrowserManifest;
  route: AiRoute;
  generated: GeneratedModule;
  modelProvider: ModelProvider;
  modelInput: ModelInput;
  cacheHit: boolean;
} | {
  ok: false;
  reason: string;
};

export type ApiCallResponse = {
  ok: true;
  data: unknown;
} | {
  ok: false;
  reason: string;
};
