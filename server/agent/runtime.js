import { randomUUID } from "node:crypto";

import env, { isMockMode } from "../config/env.js";
import { appendMessage, getOrCreateSession, getRecentMessages } from "../lib/sessionStore.js";
import { runMatchingTools } from "./tools/index.js";

const SYSTEM_PROMPT = [
  "You are Yuan Agent, a production-oriented assistant for a chat workspace.",
  "Be accurate, concise, and explicit about assumptions.",
  "If tool results are provided, treat them as verified context.",
].join(" ");

function buildToolContext(toolCalls) {
  if (toolCalls.length === 0) {
    return null;
  }

  const lines = toolCalls.map((toolCall) => {
    return `${toolCall.name}: ${JSON.stringify(toolCall.output)}`;
  });

  return [
    "Verified tool results are available for this turn.",
    ...lines,
  ].join("\n");
}

function buildModelMessages(history, toolCalls) {
  const messages = [{ role: "system", content: SYSTEM_PROMPT }];
  const toolContext = buildToolContext(toolCalls);

  if (toolContext) {
    messages.push({ role: "system", content: toolContext });
  }

  for (const message of history) {
    if (message.role === "user" || message.role === "assistant") {
      messages.push({
        role: message.role,
        content: message.content,
      });
    }
  }

  return messages;
}

function buildMockAnswer(prompt, toolCalls) {
  if (toolCalls.length > 0) {
    return [
      "The service is running in mock mode because DEEPSEEK_API_KEY is not configured.",
      `Prompt: ${prompt}`,
      `Tool results: ${JSON.stringify(toolCalls.map(({ name, output }) => ({ name, output })), null, 2)}`,
      "Wire in a real model key to move from the demo transport to a live Agent backend.",
    ].join("\n\n");
  }

  return [
    "The service is running in mock mode because DEEPSEEK_API_KEY is not configured.",
    `Prompt: ${prompt}`,
    "The backend route, session persistence, trace id generation, and tool execution slots are ready for a live model.",
  ].join("\n\n");
}

async function callDeepSeek(messages) {
  const response = await fetch(env.deepseekApiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.deepseekApiKey}`,
    },
    body: JSON.stringify({
      model: env.deepseekModel,
      messages,
      temperature: 0.3,
      max_tokens: 2000,
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`DeepSeek error ${response.status}: ${errorText}`);
  }

  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("DeepSeek returned an unexpected response payload.");
  }

  return content;
}

function chunkTextForStream(text) {
  if (!text) {
    return [];
  }

  if (/\s/.test(text)) {
    return text.split(/(\s+)/).filter(Boolean);
  }

  const chunks = [];

  for (let index = 0; index < text.length; index += 2) {
    chunks.push(text.slice(index, index + 2));
  }

  return chunks;
}

async function persistAssistantMessage({
  sessionId,
  answer,
  traceId,
  mode,
  toolCalls,
}) {
  await appendMessage(sessionId, {
    id: randomUUID(),
    role: "assistant",
    content: answer,
    createdAt: new Date().toISOString(),
    traceId,
    metadata: {
      mode,
      toolCalls,
    },
  });
}

export async function runAgentTurn({ prompt, sessionId }) {
  const trimmedPrompt = prompt?.trim();

  if (!trimmedPrompt) {
    throw new Error("Prompt is required.");
  }

  const traceId = randomUUID();
  const session = await getOrCreateSession(sessionId);
  const createdAt = new Date().toISOString();

  await appendMessage(session.id, {
    id: randomUUID(),
    role: "user",
    content: trimmedPrompt,
    createdAt,
    traceId,
  });

  const toolCalls = await runMatchingTools(trimmedPrompt);
  const history = await getRecentMessages(session.id, 16);
  const messages = buildModelMessages(history, toolCalls);
  const mode = isMockMode() ? "mock" : "live";
  const answer = isMockMode()
    ? buildMockAnswer(trimmedPrompt, toolCalls)
    : await callDeepSeek(messages);

  await persistAssistantMessage({
    sessionId: session.id,
    answer,
    traceId,
    mode,
    toolCalls,
  });

  return {
    sessionId: session.id,
    traceId,
    mode,
    toolCalls,
    answer,
  };
}

export async function runAgentTurnStream({
  prompt,
  sessionId,
  signal,
  onMeta,
  onToken,
}) {
  const trimmedPrompt = prompt?.trim();

  if (!trimmedPrompt) {
    throw new Error("Prompt is required.");
  }

  const traceId = randomUUID();
  const session = await getOrCreateSession(sessionId);
  const createdAt = new Date().toISOString();

  await appendMessage(session.id, {
    id: randomUUID(),
    role: "user",
    content: trimmedPrompt,
    createdAt,
    traceId,
  });

  const toolCalls = await runMatchingTools(trimmedPrompt);
  const history = await getRecentMessages(session.id, 16);
  const messages = buildModelMessages(history, toolCalls);
  const mode = isMockMode() ? "mock" : "live";
  const answer = isMockMode()
    ? buildMockAnswer(trimmedPrompt, toolCalls)
    : await callDeepSeek(messages);

  onMeta?.({
    sessionId: session.id,
    traceId,
    mode,
  });

  const chunks = chunkTextForStream(answer);

  for (const chunk of chunks) {
    if (signal?.aborted) {
      throw new Error("Generation interrupted.");
    }

    onToken?.(chunk);
    await new Promise((resolve) => setTimeout(resolve, 16));
  }

  await persistAssistantMessage({
    sessionId: session.id,
    answer,
    traceId,
    mode,
    toolCalls,
  });

  return {
    sessionId: session.id,
    traceId,
    mode,
    toolCalls,
    answer,
  };
}
