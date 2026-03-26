import type { StreamDoneEvent, StreamMetaEvent } from "../types/chat";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

function buildUrl(pathname: string): string {
  return `${API_BASE_URL}${pathname}`;
}

function parseEventBlock(block: string): Record<string, unknown> | null {
  const lines = block.split("\n");
  let eventName = "message";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
    }

    if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    }
  }

  if (dataLines.length === 0) {
    return null;
  }

  const payload = dataLines.join("\n");

  try {
    return JSON.parse(payload) as Record<string, unknown>;
  } catch {
    return { event: eventName, type: eventName, raw: payload };
  }
}

interface StreamChatParams {
  prompt: string;
  sessionId?: string;
  signal: AbortSignal;
  onMeta?: (payload: StreamMetaEvent) => void;
  onToken?: (token: string) => void;
  onDone?: (payload: StreamDoneEvent) => void;
  onError?: (error: Error) => void;
}

function isRecord(payload: unknown): payload is Record<string, unknown> {
  return typeof payload === "object" && payload !== null;
}

function isMetaEvent(payload: unknown): payload is StreamMetaEvent {
  if (!isRecord(payload)) {
    return false;
  }

  return (
    payload.type === "meta" &&
    typeof payload.sessionId === "string" &&
    typeof payload.traceId === "string" &&
    typeof payload.mode === "string"
  );
}

function isDoneEvent(payload: unknown): payload is StreamDoneEvent {
  if (!isRecord(payload)) {
    return false;
  }

  return (
    payload.type === "done" &&
    typeof payload.answer === "string" &&
    typeof payload.sessionId === "string" &&
    typeof payload.traceId === "string" &&
    typeof payload.mode === "string"
  );
}

export async function streamChat({
  prompt,
  sessionId,
  signal,
  onMeta,
  onToken,
  onDone,
  onError,
}: StreamChatParams): Promise<void> {
  const response = await fetch(buildUrl("/api/chat/stream"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt,
      sessionId,
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`Stream request failed with status ${response.status}`);
  }

  if (!response.body) {
    throw new Error("ReadableStream is not available in this browser.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let isDone = false;

  try {
    while (!isDone) {
      const { value, done } = await reader.read();

      if (done) {
        isDone = true;
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const eventBlocks = buffer.split("\n\n");
      buffer = eventBlocks.pop() || "";

      for (const block of eventBlocks) {
        const eventPayload = parseEventBlock(block.trim());

        if (!eventPayload) {
          continue;
        }

        if (isMetaEvent(eventPayload)) {
          onMeta?.(eventPayload);
          continue;
        }

        if (eventPayload.type === "token") {
          onToken?.((eventPayload.token as string) || "");
          continue;
        }

        if (isDoneEvent(eventPayload)) {
          onDone?.(eventPayload);
          continue;
        }

        if (eventPayload.type === "error") {
          const streamError = new Error((eventPayload.message as string) || "Stream failed.");
          onError?.(streamError);
          throw streamError;
        }
      }
    }

    if (buffer.trim()) {
      const finalPayload = parseEventBlock(buffer.trim());

      if (finalPayload && isDoneEvent(finalPayload)) {
        onDone?.(finalPayload);
      }
    }
  } finally {
    reader.releaseLock();
  }
}
