import { createReadStream } from "node:fs";
import { access } from "node:fs/promises";
import http from "node:http";
import { extname, resolve } from "node:path";

import { runAgentTurn, runAgentTurnStream } from "./agent/runtime.js";
import env from "./config/env.js";
import { parseJsonBody, sendError, sendJson } from "./lib/http.js";

const DIST_DIR = resolve(process.cwd(), "dist");

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function serveStaticAsset(pathname, response) {
  const relativePath = pathname === "/" ? "index.html" : pathname.slice(1);
  const assetPath = resolve(DIST_DIR, relativePath);

  if (!(await fileExists(assetPath))) {
    const indexPath = resolve(DIST_DIR, "index.html");

    if (!(await fileExists(indexPath))) {
      return false;
    }

    response.writeHead(200, {
      "Content-Type": MIME_TYPES[".html"],
    });
    createReadStream(indexPath).pipe(response);
    return true;
  }

  const contentType =
    MIME_TYPES[extname(assetPath).toLowerCase()] || "application/octet-stream";

  response.writeHead(200, { "Content-Type": contentType });
  createReadStream(assetPath).pipe(response);
  return true;
}

const server = http.createServer(async (request, response) => {
  const baseUrl = `http://${request.headers.host || `localhost:${env.port}`}`;
  const url = new URL(request.url || "/", baseUrl);

  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    });
    response.end();
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/health") {
    sendJson(response, 200, {
      ok: true,
      mode: env.deepseekApiKey ? "live" : "mock",
      service: "yuan-agent-api",
    });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/chat") {
    try {
      const body = await parseJsonBody(request);
      const result = await runAgentTurn({
        prompt: body.prompt,
        sessionId: body.sessionId,
      });
      sendJson(response, 200, result);
    } catch (error) {
      sendError(response, 400, error.message);
    }
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/chat/stream") {
    const abortController = new AbortController();

    request.on("aborted", () => {
      abortController.abort();
    });
    response.on("close", () => {
      if (!response.writableEnded) {
        abortController.abort();
      }
    });

    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    });

    const writeEvent = (type, payload) => {
      response.write(`event: ${type}\n`);
      response.write(`data: ${JSON.stringify({ type, ...payload })}\n\n`);
    };

    try {
      const body = await parseJsonBody(request);
      const result = await runAgentTurnStream({
        prompt: body.prompt,
        sessionId: body.sessionId,
        signal: abortController.signal,
        onMeta(meta) {
          writeEvent("meta", meta);
        },
        onToken(token) {
          writeEvent("token", { token });
        },
      });

      writeEvent("done", {
        answer: result.answer,
        sessionId: result.sessionId,
        traceId: result.traceId,
        mode: result.mode,
        toolCalls: result.toolCalls,
      });
      response.end();
    } catch (error) {
      writeEvent("error", { message: error.message || "Stream failed." });
      response.end();
    }

    return;
  }

  if (env.nodeEnv === "production" && (await serveStaticAsset(url.pathname, response))) {
    return;
  }

  sendError(response, 404, "Route not found.");
});

server.listen(env.port, () => {
  console.log(`yuan-agent-api listening on http://localhost:${env.port}`);
});
