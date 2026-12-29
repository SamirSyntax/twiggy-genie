import { API_URL, ApiError } from "./api";

/** Reads a Server-Sent Events response. fetch is used because EventSource can't send the auth header. */
export async function readEvents(
  path: string,
  token: string,
  onEvent: (name: string, data: Record<string, unknown>) => void,
  init: { body?: unknown; signal?: AbortSignal; onOpen?: () => void } = {},
) {
  const response = await fetch(`${API_URL}${path}`, {
    method: init.body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream", "Content-Type": "application/json" },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: init.signal,
  });
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(data.error || "The live connection failed.", response.status);
  }
  init.onOpen?.();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      let name = "", data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) name = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (name && data) onEvent(name, JSON.parse(data));
    }
  }
}
