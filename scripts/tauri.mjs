// Runs the Tauri CLI with ~/.cargo/bin on the PATH, on every system: rustup puts cargo there,
// but a shell that never loaded its profile (an editor, a GUI launcher) may not know it.
// A plain `PATH=... tauri` prefix only works in POSIX shells; Windows runs npm scripts in cmd.exe.
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

const env = { ...process.env };
const key = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
env[key] = [join(homedir(), ".cargo", "bin"), env[key]].filter(Boolean).join(delimiter);

const child = spawn("tauri", process.argv.slice(2), { stdio: "inherit", env, shell: process.platform === "win32" });
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
child.on("error", (e) => {
  console.error(e.message);
  process.exit(1);
});
