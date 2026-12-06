#!/usr/bin/env node
import { Listr } from "listr2";
import { execa } from "execa";

const includeMutation = process.argv.includes("--mutation");

const checks = [
  { title: "Lint · oxlint", command: "oxlint", args: [] },
  { title: "Format · oxfmt", command: "oxfmt", args: ["--check", "."] },
  { title: "Dead code · knip", command: "knip", args: [] },
  { title: "Types · tsc", command: "tsc", args: ["--noEmit", "-p", "tsconfig.json"] },
  { title: "Tests · vitest + coverage", command: "vitest", args: ["run", "--coverage"] },
  { title: "Build · vite", command: "vite", args: ["build"] },
];

if (includeMutation) checks.push({ title: "Mutation · stryker", command: "stryker", args: ["run"] });

const TAIL = 4000;

function tail(text) {
  const lines = text.trimEnd().split("\n");
  return lines.slice(-12).join("\n");
}

async function run(command, args) {
  const child = execa(command, args, {
    preferLocal: true,
    reject: false,
    all: true,
    env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
  });

  let buffer = "";
  child.all?.on("data", (chunk) => {
    buffer = (buffer + chunk).slice(-TAIL);
  });

  const result = await child;
  if (result.exitCode !== 0) throw new Error(`${command} exited with ${result.exitCode}\n\n${tail(buffer)}`);
}

const tasks = new Listr(
  checks.map(({ title, command, args }) => ({
    title,
    task: async () => run(command, args),
  })),
  {
    exitOnError: true,
    rendererOptions: { collapseErrors: false, showErrorMessage: true },
  },
);

try {
  await tasks.run();
  console.log("\nAll checks passed.");
} catch {
  console.error("\nDoctor found a problem; the first failing check is above.");
  process.exitCode = 1;
}
