import type { ApiCallResponse, BackgroundRequest, PrepareResponse } from "../shared/types";

const FRAME_ID = "ai-browser-plugin-frame";
const LOADING_ID = "ai-browser-plugin-loading";

let activeFrame: HTMLIFrameElement | undefined;

void boot();

async function boot(): Promise<void> {
  try {
    if (window.top !== window || document.getElementById(FRAME_ID) || document.getElementById(LOADING_ID)) {
      return;
    }

    await prepareAndRender(location.pathname, false);
  } catch (error) {
    renderContentError(error instanceof Error ? error.message : String(error));
  }
}

async function prepareAndRender(pathname: string, keepFrame: boolean): Promise<void> {
  const loading = mountLoadingOverlay(`AI \u63d2\u4ef6\u6b63\u5728\u51c6\u5907 ${pathname}...`);

  const response = await sendToBackground<PrepareResponse>({
    type: "AI_BROWSER_PREPARE",
    origin: location.origin,
    pathname
  });

  if (!response.ok) {
      updateLoadingOverlay(loading, `AI \u6d4f\u89c8\u5668\u63d2\u4ef6\u9519\u8bef\uff1a${response.reason}`, true);
    return;
  }

  loading.remove();
  const frame = keepFrame && activeFrame ? activeFrame : mountSandboxFrame();
  activeFrame = frame;

  if (keepFrame) {
    frame.contentWindow?.postMessage({
      source: "ai-browser-content",
      type: "INIT",
      payload: response
    }, "*");
    return;
  }

  wireSandboxMessages(frame);
  postToFrameOnLoad(frame, {
    source: "ai-browser-content",
    type: "INIT",
    payload: response
  });
}

function mountSandboxFrame(): HTMLIFrameElement {
  const frame = document.createElement("iframe");
  frame.id = FRAME_ID;
  frame.style.position = "fixed";
  frame.style.inset = "0";
  frame.style.width = "100vw";
  frame.style.height = "100vh";
  frame.style.border = "0";
  frame.style.zIndex = "2147483647";
  frame.style.background = "#f6f7f9";
  frame.src = chrome.runtime.getURL("sandbox/index.html");
  document.documentElement.appendChild(frame);
  return frame;
}

function wireSandboxMessages(frame: HTMLIFrameElement): void {
  window.addEventListener("message", async (event) => {
    if (event.source !== frame.contentWindow || event.data?.source !== "ai-browser-sandbox") {
      return;
    }

    if (event.data.type === "API_CALL") {
      const apiResponse = await sendToBackground<ApiCallResponse>({
        type: "AI_BROWSER_API_CALL",
        origin: location.origin,
        apiId: event.data.apiId,
        params: event.data.params,
        body: event.data.body
      }).catch((error: Error): ApiCallResponse => ({ ok: false, reason: error.message }));

      frame.contentWindow?.postMessage({
        source: "ai-browser-content",
        type: "API_RESULT",
        requestId: event.data.requestId,
        response: apiResponse
      }, "*");
    }

    if (event.data.type === "NAVIGATE") {
      history.pushState(null, "", event.data.path);
      await prepareAndRender(event.data.path, true);
    }

    if (event.data.type === "REGENERATE") {
      const targetPath = location.pathname;
      const clearResponse = await sendToBackground<{ ok: true; removed: number } | { ok: false; reason: string }>({
        type: "AI_BROWSER_CLEAR_ORIGIN_CACHE",
        origin: location.origin
      });
      if (!clearResponse.ok) {
        frame.contentWindow?.postMessage({
          source: "ai-browser-content",
          type: "PREPARE_ERROR",
          reason: clearResponse.reason
        }, "*");
        return;
      }
      await prepareAndRender(targetPath, true);
    }
  });
}

function postToFrameOnLoad(frame: HTMLIFrameElement, message: unknown): void {
  frame.addEventListener("load", () => {
    frame.contentWindow?.postMessage(message, "*");
  }, { once: true });
}

function sendToBackground<T>(message: BackgroundRequest): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response: T | undefined) => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
        return;
      }
      if (typeof response === "undefined") {
        reject(new Error("Background returned an empty response"));
        return;
      }
      resolve(response);
    });
  });
}

function mountLoadingOverlay(message: string): HTMLElement {
  const overlay = document.createElement("section");
  overlay.id = LOADING_ID;
  overlay.style.position = "fixed";
  overlay.style.inset = "0";
  overlay.style.zIndex = "2147483647";
  overlay.style.display = "grid";
  overlay.style.placeItems = "center";
  overlay.style.background = "#f6f7f9";
  overlay.style.font = "14px/1.5 Arial, sans-serif";
  overlay.style.color = "#172033";

  const card = document.createElement("div");
  card.style.width = "min(560px, calc(100vw - 32px))";
  card.style.border = "1px solid #d9e0ea";
  card.style.borderRadius = "8px";
  card.style.background = "#ffffff";
  card.style.padding = "22px";
  card.style.boxShadow = "0 12px 36px rgba(15,23,42,0.08)";

  const title = document.createElement("h1");
  title.textContent = "AI \u6d4f\u89c8\u5668\u63d2\u4ef6";
  title.style.margin = "0";
  title.style.fontSize = "20px";

  const body = document.createElement("p");
  body.dataset.aiLoadingMessage = "true";
  body.textContent = message;
  body.style.margin = "10px 0 0";
  body.style.color = "#475064";

  const elapsed = document.createElement("p");
  elapsed.style.margin = "10px 0 0";
  elapsed.style.color = "#6b7280";
  elapsed.style.fontSize = "12px";

  const startedAt = performance.now();
  const timer = window.setInterval(() => {
    elapsed.textContent = `Elapsed ${Math.round((performance.now() - startedAt) / 1000)}s`;
  }, 500);
  overlay.dataset.timer = String(timer);

  card.append(title, body, elapsed);
  overlay.appendChild(card);
  document.documentElement.appendChild(overlay);
  return overlay;
}

function updateLoadingOverlay(overlay: HTMLElement, message: string, isError = false): void {
  const text = overlay.querySelector<HTMLElement>("[data-ai-loading-message]");
  if (text) {
    text.textContent = message;
    text.style.color = isError ? "#b42318" : "#475064";
  }
}

function renderContentError(message: string): void {
  const oldFrame = document.getElementById(FRAME_ID);
  const oldLoading = document.getElementById(LOADING_ID);
  oldFrame?.remove();
  oldLoading?.remove();

  const panel = mountLoadingOverlay(`AI \u6d4f\u89c8\u5668\u63d2\u4ef6\u9519\u8bef\uff1a${message}`);
  updateLoadingOverlay(panel, `AI \u6d4f\u89c8\u5668\u63d2\u4ef6\u9519\u8bef\uff1a${message}`, true);
}
