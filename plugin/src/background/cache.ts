import type { GeneratedModule } from "../shared/types";

export async function getCachedModule(key: string): Promise<GeneratedModule | undefined> {
  const result = await chrome.storage.local.get(key);
  return result[key] as GeneratedModule | undefined;
}

export async function setCachedModule(key: string, generated: GeneratedModule): Promise<void> {
  await chrome.storage.local.set({ [key]: generated });
}

export async function sha256(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

