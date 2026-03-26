import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const DATA_DIR = resolve(process.cwd(), ".data");
const DATA_FILE = resolve(DATA_DIR, "chat-sessions.json");

let loaded = false;
let sessions = {};

async function ensureLoaded() {
  if (loaded) {
    return;
  }

  loaded = true;

  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    sessions = parsed.sessions || {};
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
}

async function persist() {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(
    DATA_FILE,
    JSON.stringify({ sessions }, null, 2),
    "utf8",
  );
}

export async function getOrCreateSession(sessionId) {
  await ensureLoaded();

  const now = new Date().toISOString();
  const id = sessionId || randomUUID();

  if (!sessions[id]) {
    sessions[id] = {
      id,
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    await persist();
  }

  return sessions[id];
}

export async function appendMessage(sessionId, message) {
  const session = await getOrCreateSession(sessionId);
  session.messages.push(message);
  session.updatedAt = new Date().toISOString();
  await persist();
  return session;
}

export async function getRecentMessages(sessionId, limit = 12) {
  const session = await getOrCreateSession(sessionId);
  return session.messages.slice(-limit);
}
