import "server-only";
import { z } from "zod";

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;
const optional = z.preprocess(blankToUndefined, z.string().trim().optional());

export function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const envSchema = z.object({
  APP_NAME: z.preprocess(blankToUndefined, z.string().trim().default("Student Daily Command Center")),
  APP_URL: z.preprocess(
    blankToUndefined,
    z.url({ protocol: /^https?$/ }).default("http://localhost:3000"),
  ),
  DATABASE_URL: z.preprocess(blankToUndefined, z.string().trim().default("file:./data/app.db")),
  DATABASE_AUTH_TOKEN: optional,
  SETUP_CODE: optional,
  DEFAULT_TIMEZONE: z.preprocess(
    blankToUndefined,
    z.string().refine(isTimezone, "must be a time zone name such as Europe/Paris").default("UTC"),
  ),
});

/**
 * Fills blanks from what a cloud host provides, so that installs there need no
 * settings typed in: Vercel gives the address, and Turso the database.
 */
function withHostDefaults(env: Record<string, string | undefined>) {
  const site = env.VERCEL_PROJECT_PRODUCTION_URL;
  return {
    ...env,
    APP_URL: env.APP_URL || (site ? `https://${site}` : undefined),
    DATABASE_URL: env.DATABASE_URL || env.TURSO_DATABASE_URL,
    DATABASE_AUTH_TOKEN: env.DATABASE_AUTH_TOKEN || env.TURSO_AUTH_TOKEN,
  };
}

export function readConfig(rawEnv: Record<string, string | undefined>) {
  const env = withHostDefaults(rawEnv);
  if (rawEnv.VERCEL && !env.DATABASE_URL?.trim()) {
    // Files written there disappear, so a local database would lose everything.
    throw new Error("Connect a hosted database to this project, then redeploy. See the README.");
  }
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Check these settings in your environment:\n${problems.join("\n")}`);
  }
  const v = parsed.data;
  return {
    appName: v.APP_NAME,
    appUrl: v.APP_URL.replace(/\/+$/, ""),
    secureCookies: v.APP_URL.startsWith("https://"),
    databaseUrl: v.DATABASE_URL,
    databaseAuthToken: v.DATABASE_AUTH_TOKEN,
    setupCode: v.SETUP_CODE,
    defaultTimezone: v.DEFAULT_TIMEZONE,
  };
}

let cached: ReturnType<typeof readConfig> | undefined;

/** Read when first used, so one built image works with any settings. */
export function config() {
  return (cached ??= readConfig(process.env));
}
