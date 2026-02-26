import { spawn } from "node:child_process";

const rawArgs = process.argv.slice(2);
const firstArg = rawArgs[0];
const hasExplicitGame = typeof firstArg === "string" && /^\d+$/.test(firstArg);
const requestedGame = hasExplicitGame ? firstArg : "1";
const viteArgs = hasExplicitGame ? rawArgs.slice(1) : rawArgs;

const vite = spawn("vite", viteArgs, {
  stdio: "inherit",
  env: {
    ...process.env,
    VITE_GAME_ENTRY: requestedGame
  }
});

vite.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
