import { spawn } from "node:child_process";

const open = process.argv[2];
const children = [
  spawn("npx", ["tsx", "server/main.ts"], { stdio: "inherit" }),
  spawn("npx", ["vite", ...(open ? ["--open", open] : [])], { stdio: "inherit" }),
];

const stop = () => {
  for (const child of children) child.kill("SIGTERM");
  process.exit(0);
};

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
