import type { AiBrowserManifest, AiRoute } from "../shared/types";

export async function loadManifest(origin: string): Promise<AiBrowserManifest> {
  const response = await fetch(`${origin}/.well-known/ai-browser/manifest.json`, {
    credentials: "include"
  });
  if (!response.ok) {
    throw new Error(`Manifest request failed: ${response.status}`);
  }
  const manifest = (await response.json()) as AiBrowserManifest;
  validateManifest(manifest);
  return manifest;
}

export function findRoute(manifest: AiBrowserManifest, pathname: string): AiRoute | undefined {
  for (const route of manifest.routes) {
    const params = matchRoute(route.path, pathname);
    if (params) {
      return { ...route, params };
    }
  }
  return undefined;
}

function matchRoute(pattern: string, pathname: string): Record<string, string> | undefined {
  const patternParts = pattern.split("/").filter(Boolean);
  const pathParts = pathname.split("/").filter(Boolean);
  if (patternParts.length !== pathParts.length) {
    return undefined;
  }

  const params: Record<string, string> = {};
  for (let index = 0; index < patternParts.length; index += 1) {
    const patternPart = patternParts[index];
    const pathPart = pathParts[index];
    const match = /^\{(.+)\}$/.exec(patternPart);
    if (match) {
      params[match[1]] = decodeURIComponent(pathPart);
      continue;
    }
    if (patternPart !== pathPart) {
      return undefined;
    }
  }
  return params;
}

function validateManifest(manifest: AiBrowserManifest): void {
  if (!manifest.version || !manifest.apiBase || !manifest.site || !Array.isArray(manifest.routes) || !manifest.apis) {
    throw new Error("Invalid AI browser manifest");
  }
}
