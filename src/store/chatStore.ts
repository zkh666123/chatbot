import { create } from "zustand";

import { streamChat } from "../services/chatStream";
import type { ChatMessage, InputChannel, StreamDoneEvent, StreamMetaEvent, StreamMode } from "../types/chat";

const SESSION_STORAGE_KEY = "yuan-agent-session-id";
const PROMPTS_STORAGE_KEY = "yuan-agent-prompts";
const FLUSH_INTERVAL_MS = 24;
const FLUSH_UNITS_PER_TICK = 3;

let activeController: AbortController | null = null;
let flushTimer: number | null = null;

function splitDisplayUnits(value: string): string[] {
  // Prefer word-like chunks for Latin text and single-character chunks for CJK text.
  return value.match(/[\u4e00-\u9fff]|[^\s\u4e00-\u9fff]+|\s+/g) || [];
}

function takeBufferedChunk(buffer: string, unitCount: number): { chunk: string; rest: string } {
  if (!buffer) {
    return { chunk: "", rest: "" };
  }

  const units = splitDisplayUnits(buffer);
  const chunk = units.slice(0, unitCount).join("");

  if (!chunk) {
    return { chunk: buffer, rest: "" };
  }

  return {
    chunk,
    rest: buffer.slice(chunk.length),
  };
}

function createMessage(role: ChatMessage["role"], content: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role,
    content,
    createdAt: Date.now(),
    ...extra,
  };
}

function readStorage<T>(key: string, fallbackValue: T): T {
  try {
    const rawValue = window.localStorage.getItem(key);
    return rawValue ? (JSON.parse(rawValue) as T) : fallbackValue;
  } catch {
    return fallbackValue;
  }
}

function writeStorage<T>(key: string, value: T): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function stopFlushLoop(): void {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
}

interface ChatState {
  messages: ChatMessage[];
  input: string;
  sessionId: string;
  recentPrompt: string;
  prevPrompt: string[];
  streamBuffer: string;
  activeAssistantId: string | null;
  loading: boolean;
  streamMode: StreamMode;
  inputChannel: InputChannel;
  hydrateFromStorage: () => void;
  setInput: (value: string) => void;
  setRecentPrompt: (value: string) => void;
  onSent: (promptValue?: string) => Promise<void>;
  stopGenerating: () => void;
  syncVoiceTranscript: (transcript: string) => void;
  newChat: () => void;
  deletePromptByIndex: (index: number) => void;
}

export const useChatStore = create<ChatState>((set, get) => {
  const flushBufferedContent = () => {
    const currentState = get();

    if (!currentState.activeAssistantId || !currentState.streamBuffer) {
      stopFlushLoop();
      return;
    }

    const { chunk, rest } = takeBufferedChunk(currentState.streamBuffer, FLUSH_UNITS_PER_TICK);

    // Rendering follows a steady UI cadence instead of raw network arrival timing.
    set({
      streamBuffer: rest,
      messages: currentState.messages.map((message) => {
        if (message.id !== currentState.activeAssistantId) {
          return message;
        }

        return {
          ...message,
          content: `${message.content}${chunk}`,
        };
      }),
    });

    if (rest) {
      flushTimer = window.setTimeout(flushBufferedContent, FLUSH_INTERVAL_MS);
      return;
    }

    stopFlushLoop();
  };

  const ensureFlushLoop = () => {
    if (flushTimer !== null) {
      return;
    }

    flushTimer = window.setTimeout(flushBufferedContent, FLUSH_INTERVAL_MS);
  };

  const flushAllBufferedContent = () => {
    const currentState = get();

    if (!currentState.activeAssistantId || !currentState.streamBuffer) {
      stopFlushLoop();
      return;
    }

    stopFlushLoop();

    set({
      streamBuffer: "",
      messages: currentState.messages.map((message) => {
        if (message.id !== currentState.activeAssistantId) {
          return message;
        }

        return {
          ...message,
          content: `${message.content}${currentState.streamBuffer}`,
        };
      }),
    });
  };

  return {
    messages: [],
    input: "",
    sessionId: "",
    recentPrompt: "",
    prevPrompt: [],
    streamBuffer: "",
    activeAssistantId: null,
    loading: false,
    streamMode: "idle",
    inputChannel: "text",
    hydrateFromStorage() {
      set({
        sessionId: readStorage<string>(SESSION_STORAGE_KEY, ""),
        prevPrompt: readStorage<string[]>(PROMPTS_STORAGE_KEY, []),
      });
    },
    setInput(value) {
      set({
        input: value,
        inputChannel: "text",
      });
    },
    setRecentPrompt(value) {
      set({
        recentPrompt: value,
      });
    },
    async onSent(promptValue) {
      const state = get();
      const prompt = (typeof promptValue === "string" ? promptValue : state.input).trim();

      if (!prompt || state.loading) {
        return;
      }

      const userMessage = createMessage("user", prompt);
      const assistantMessage = createMessage("assistant", "", { streaming: true });
      const assistantId = assistantMessage.id;
      const nextPromptHistory = [prompt, ...state.prevPrompt.filter((item) => item !== prompt)].slice(0, 30);

      writeStorage(PROMPTS_STORAGE_KEY, nextPromptHistory);
      stopFlushLoop();

      set({
        loading: true,
        streamMode: "streaming",
        recentPrompt: prompt,
        prevPrompt: nextPromptHistory,
        streamBuffer: "",
        activeAssistantId: assistantId,
        input: "",
        inputChannel: "text",
        messages: [...state.messages, userMessage, assistantMessage],
      });

      activeController = new AbortController();

      try {
        await streamChat({
          prompt,
          sessionId: state.sessionId,
          signal: activeController.signal,
          onMeta(payload: StreamMetaEvent) {
            set({ sessionId: payload.sessionId });
            writeStorage(SESSION_STORAGE_KEY, payload.sessionId);
          },
          onToken(token: string) {
            set((currentState) => ({
              streamBuffer: `${currentState.streamBuffer}${token}`,
            }));
            ensureFlushLoop();
          },
          onDone(payload: StreamDoneEvent) {
            flushAllBufferedContent();
            set((currentState) => ({
              streamBuffer: "",
              activeAssistantId: null,
              messages: currentState.messages.map((message) => {
                if (message.id !== assistantId) {
                  return message;
                }

                return {
                  ...message,
                  content: payload.answer || message.content,
                  streaming: false,
                  traceId: payload.traceId,
                };
              }),
            }));
          },
          onError(error) {
            flushAllBufferedContent();
            set((currentState) => ({
              streamBuffer: "",
              activeAssistantId: null,
              messages: currentState.messages.map((message) => {
                if (message.id !== assistantId) {
                  return message;
                }

                return {
                  ...message,
                  content: `Request failed: ${error.message}`,
                  streaming: false,
                  error: true,
                };
              }),
            }));
          },
        });

        set({
          streamMode: "done",
        });
      } catch (error) {
        const streamError = error as Error;
        stopFlushLoop();

        if (streamError.name !== "AbortError") {
          flushAllBufferedContent();
          set((currentState) => ({
            streamBuffer: "",
            activeAssistantId: null,
            messages: currentState.messages.map((message) => {
              if (message.id !== assistantId) {
                return message;
              }

              if (message.content) {
                return { ...message, streaming: false, error: true };
              }

              return {
                ...message,
                content: `Request failed: ${streamError.message}`,
                streaming: false,
                error: true,
              };
            }),
          }));
        } else {
          set((currentState) => ({
            streamBuffer: "",
            activeAssistantId: null,
            messages: currentState.messages.map((message) => {
              if (message.id !== assistantId) {
                return message;
              }

              return {
                ...message,
                streaming: false,
              };
            }),
          }));
        }
      } finally {
        activeController = null;
        stopFlushLoop();
        set({
          loading: false,
        });
      }
    },
    stopGenerating() {
      const { activeAssistantId } = get();
      activeController?.abort();
      activeController = null;
      stopFlushLoop();
      set((currentState) => ({
        loading: false,
        streamBuffer: "",
        activeAssistantId: null,
        streamMode: "stopped",
        messages: currentState.messages.map((message) => {
          if (message.id !== activeAssistantId) {
            return message;
          }

          return {
            ...message,
            streaming: false,
          };
        }),
      }));
    },
    syncVoiceTranscript(transcript) {
      set({
        inputChannel: "voice",
        input: transcript,
      });
      void get().onSent(transcript);
    },
    newChat() {
      get().stopGenerating();
      set({
        messages: [],
        sessionId: "",
        recentPrompt: "",
        input: "",
        streamBuffer: "",
        activeAssistantId: null,
        streamMode: "idle",
        inputChannel: "text",
      });
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    },
    deletePromptByIndex(index) {
      set((currentState) => {
        const next = [...currentState.prevPrompt];
        next.splice(index, 1);
        writeStorage(PROMPTS_STORAGE_KEY, next);
        return { prevPrompt: next };
      });
    },
  };
});
