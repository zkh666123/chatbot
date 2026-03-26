export type StreamMode = "idle" | "streaming" | "stopped" | "done";
export type InputChannel = "text" | "voice";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  streaming?: boolean;
  error?: boolean;
  traceId?: string;
}

export interface StreamMetaEvent {
  type: "meta";
  sessionId: string;
  traceId: string;
  mode: string;
}

export interface StreamTokenEvent {
  type: "token";
  token: string;
}

export interface StreamDoneEvent {
  type: "done";
  answer: string;
  sessionId: string;
  traceId: string;
  mode: string;
}
