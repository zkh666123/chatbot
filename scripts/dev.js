import { spawn } from "node:child_process";
import { resolve } from "node:path";

const cwd = process.cwd();
const viteBin = resolve(cwd, "node_modules", "vite", "bin", "vite.js");
const children = [];
let shuttingDown = false;

function startProcess(name, command, args, extraEnv = {}) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    stdio: "inherit",
  });

  children.push(child);

  child.on("exit", (code) => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;

    for (const sibling of children) {
      if (sibling !== child && !sibling.killed) {
        sibling.kill();
      }
    }

    process.exit(code ?? 0);
  });

  return child;
}

function shutdown() {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

startProcess("api", "node", ["server/index.js"]);
startProcess("web", "node", [viteBin]);
