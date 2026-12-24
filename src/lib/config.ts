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

export function readConfig(env: Record<string, string | undefined>) {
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
