import type { AiBrowserManifest } from "../shared/types";

export async function callApi(
  manifest: AiBrowserManifest,
  apiId: string,
  params: Record<string, unknown> = {},
  body?: unknown
): Promise<unknown> {
  const spec = manifest.apis[apiId];
  if (!spec) {
    throw new Error(`Unknown API: ${apiId}`);
  }

  let path = spec.path;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") {
      continue;
    }
    const placeholder = `{${key}}`;
    if (path.includes(placeholder)) {
      path = path.replaceAll(placeholder, encodeURIComponent(String(value)));
    } else if (spec.method === "GET") {
      query.set(key, String(value));
    }
  }

  const url = `${manifest.apiBase}${path}${query.toString() ? `?${query.toString()}` : ""}`;
  const response = await fetch(url, {
    method: spec.method,
    credentials: "include",
    headers: {
      "Content-Type": "application/json"
    },
    body: spec.method === "GET" ? undefined : JSON.stringify(body ?? params)
  });

  if (!response.ok) {
    throw new Error(`API ${apiId} failed: ${response.status}`);
  }
  return response.json();
}
