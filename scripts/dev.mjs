import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const open = args[0]?.startsWith("/") ? args.shift() : null;
const viteArgs = ["vite", "--host", ...(open ? ["--open", open] : [])];

const api = spawn("npx", ["tsx", "server/main.ts"], { stdio: "inherit" });
const vite = spawn("npx", viteArgs, { stdio: "inherit" });

api.on("exit", (code) => {
  if (code && code !== 0) {
    console.error("\nThe API could not start — port 5175 is taken. Stop the other dev server and try again.");
    vite.kill("SIGTERM");
    process.exit(code);
  }
});

const stop = () => {
  api.kill("SIGTERM");
  vite.kill("SIGTERM");
  process.exit(0);
};

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
