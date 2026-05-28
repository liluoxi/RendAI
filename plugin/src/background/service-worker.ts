import { callApi } from "./api-proxy";
import { getCachedModule, setCachedModule, sha256 } from "./cache";
import { findRoute, loadManifest } from "./manifest-loader";
import {
  buildModelInput,
  generateRestrictedFrontendCode,
  getConfiguredModelProvider,
  validateGeneratedModule
} from "./model-client";
import type { AiBrowserManifest, BackgroundRequest } from "../shared/types";

const manifestCache = new Map<string, AiBrowserManifest>();

chrome.runtime.onMessage.addListener((request: BackgroundRequest, _sender, sendResponse) => {
  handleMessage(request)
    .then(sendResponse)
    .catch((error: Error) => sendResponse({ ok: false, reason: error.message }));
  return true;
});

async function handleMessage(request: BackgroundRequest) {
  if (request.type === "AI_BROWSER_PREPARE") {
    const manifest = await getManifest(request.origin);
    const route = findRoute(manifest, request.pathname);
    if (!route) {
      return { ok: false, reason: `No AI route matched ${request.pathname}` };
    }
    const modelInput = buildModelInput(manifest, route);
    const modelConfig = await getConfiguredModelProvider();

    const cacheKey = await getRouteCacheKey(request.origin, manifest, route, modelConfig);
    const cached = await getCachedModule(cacheKey);
    if (cached) {
      return {
        ok: true,
        manifest,
        route,
        generated: cached,
        modelProvider: modelConfig.provider,
        modelInput,
        cacheHit: true
      };
    }

    const { generated, provider, modelInput: generatedModelInput } = await generateRestrictedFrontendCode(manifest, route);
    validateGeneratedModule(generated, manifest, route);
    await setCachedModule(cacheKey, generated);
    return {
      ok: true,
      manifest,
      route,
      generated,
      modelProvider: provider,
      modelInput: generatedModelInput,
      cacheHit: false
    };
  }

  if (request.type === "AI_BROWSER_CLEAR_ORIGIN_CACHE") {
    const removed = await clearOriginGeneratedCache(request.origin);
    return { ok: true, removed };
  }

  if (request.type === "AI_BROWSER_API_CALL") {
    const manifest = await getManifest(request.origin);
    const data = await callApi(manifest, request.apiId, request.params, request.body);
    return { ok: true, data };
  }

  return { ok: false, reason: "Unknown request type" };
}

async function getRouteCacheKey(
  origin: string,
  manifest: AiBrowserManifest,
  route: NonNullable<ReturnType<typeof findRoute>>,
  modelConfig: { provider: string; model: string }
): Promise<string> {
  const hash = await sha256(JSON.stringify({
    origin,
    route,
    apis: route.apis.map((apiId) => [apiId, manifest.apis[apiId]]),
    theme: manifest.theme,
    runtimeVersion: "1.0",
    safetyVersion: "8-chinese-ui",
    modelProvider: modelConfig.provider,
    model: modelConfig.model
  }));
  return `generated:${origin}:${hash}`;
}

async function clearOriginGeneratedCache(origin: string): Promise<number> {
  const all = await chrome.storage.local.get(null);
  const originPrefix = `generated:${origin}:`;
  const legacyGeneratedKey = /^generated:[a-f0-9]{64}$/;
  const keys = Object.keys(all).filter((key) => key.startsWith(originPrefix) || legacyGeneratedKey.test(key));
  if (keys.length > 0) {
    await chrome.storage.local.remove(keys);
  }
  return keys.length;
}

async function getManifest(origin: string): Promise<AiBrowserManifest> {
  const cached = manifestCache.get(origin);
  if (cached) {
    return cached;
  }
  const manifest = await loadManifest(origin);
  manifestCache.set(origin, manifest);
  return manifest;
}
