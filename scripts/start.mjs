// Runs the production build without Docker. The standalone build leaves out its
// static files, so put them in place, then start from the project folder so that
// relative paths such as ./data/app.db stay where the host expects.
import { cpSync, existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const built = path.join(root, ".next/standalone");
if (!existsSync(path.join(built, "server.js"))) {
  console.error("Run npm run build first.");
  process.exit(1);
}
if (existsSync(".env")) process.loadEnvFile(".env");
const url = process.env.DATABASE_URL || "file:./data/app.db";
if (url.startsWith("file:") && !url.startsWith("file:/")) {
  process.env.DATABASE_URL = `file:${path.resolve(root, url.slice("file:".length))}`;
}
cpSync(path.join(root, ".next/static"), path.join(built, ".next/static"), { recursive: true });
await import(pathToFileURL(path.join(built, "server.js")).href);
