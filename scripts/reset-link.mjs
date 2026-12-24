// Prints a one-time password reset link. Run it on the server when the host is
// locked out, because the app's own reset links need a signed-in host.
//   Docker:   docker compose exec app node scripts/reset-link.mjs you@example.com
//   Without:  node --env-file=.env scripts/reset-link.mjs you@example.com
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@libsql/client";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: node scripts/reset-link.mjs <email>");
  process.exit(1);
}

const client = createClient({
  url: process.env.DATABASE_URL || "file:./data/app.db",
  authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
  timeout: 5000,
});
const { rows } = await client.execute({
  sql: "select id from users where email = ?",
  args: [email],
});
const userId = rows[0]?.id;
if (!userId) {
  console.error(`No account uses ${email}.`);
  process.exit(1);
}

const token = randomBytes(32).toString("base64url");
const now = Date.now();
await client.batch(
  [
    { sql: "delete from password_resets where user_id = ?", args: [userId] },
    {
      sql: "insert into password_resets (token_hash, user_id, expires_at, created_at) values (?, ?, ?, ?)",
      args: [createHash("sha256").update(token).digest("hex"), userId, now + 86_400_000, now],
    },
  ],
  "write",
);
const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
console.log(`This link works once, within 24 hours:\n${appUrl}/reset?token=${token}`);
