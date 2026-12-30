// Starts the backend and the frontend together. Fetches whatever is missing first.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const frontendPort = process.env.FRONTEND_PORT ?? "5180";
const backendPort = process.env.BACKEND_PORT ?? "8780";
const shell = process.platform === "win32";

function run(cmd, args) {
  const result = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell });
  if (result.status !== 0) {
    console.error(`\n"${cmd} ${args.join(" ")}" failed. See the messages above.`);
    process.exit(result.status ?? 1);
  }
}

if (!existsSync(join(root, "node_modules"))) {
  console.log("Installing the frontend packages (first run only)...");
  run("npm", ["install"]);
}
console.log("Checking the backend packages...");
run("uv", ["sync", "--quiet"]);

const children = [
  spawn(
    "uv",
    ["run", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", backendPort, ...(process.env.NO_RELOAD ? [] : ["--reload", "--reload-dir", "backend"])],
    { cwd: root, stdio: "inherit", shell },
  ),
  spawn("npm", ["run", "dev", "-w", "frontend"], {
    cwd: root,
    stdio: "inherit",
    shell,
    env: { ...process.env, FRONTEND_PORT: frontendPort, BACKEND_PORT: backendPort },
  }),
];

console.log(`\nAccountable Support is starting. Open http://localhost:${frontendPort}\n`);

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exit(code);
}
for (const child of children) child.on("exit", (code) => stop(code ?? 0));
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
