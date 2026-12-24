import { expect, test } from "vitest";
import type { Term } from "@/db/schema";
import { readConfig } from "@/lib/config";
import { todayIn } from "@/lib/dates";
import { currentTerm } from "@/lib/terms";

test("today follows the student's time zone, not the server's", () => {
  const instant = new Date("2030-03-01T20:00:00Z");
  expect(todayIn("Asia/Kolkata", instant)).toBe("2030-03-02");
  expect(todayIn("America/Los_Angeles", instant)).toBe("2030-03-01");
});

test("the current term is active, includes today, and started most recently", () => {
  const term = (id: string, startDate: string, endDate: string | null, archivedAt = null) =>
    ({ id, startDate, endDate, archivedAt }) as Term;
  const all = [
    term("open", "2030-01-01", null),
    term("ends-today", "2030-02-01", "2030-03-01"),
    term("future", "2030-04-01", null),
    { ...term("archived", "2030-02-20", null), archivedAt: 1 },
  ];
  expect(currentTerm(all, "2030-03-01")?.id).toBe("ends-today");
  expect(currentTerm(all, "2030-03-02")?.id).toBe("open");
  expect(currentTerm(all, "2029-12-31")).toBeNull();
});

test("settings fall back when blank and name what is wrong", () => {
  const blank = readConfig({ APP_URL: "", SETUP_CODE: " ", DATABASE_URL: "" });
  expect(blank).toMatchObject({
    appUrl: "http://localhost:3000",
    setupCode: undefined,
    secureCookies: false,
  });
  expect(readConfig({ APP_URL: "https://a.example/" })).toMatchObject({
    appUrl: "https://a.example",
    secureCookies: true,
  });
  expect(() => readConfig({ DEFAULT_TIMEZONE: "Mars/Base" })).toThrow(/DEFAULT_TIMEZONE/);
});

test("a cloud host's own variables are enough, and a missing database is refused", () => {
  const vercel = { VERCEL: "1", VERCEL_PROJECT_PRODUCTION_URL: "my-app.example" };
  expect(() => readConfig(vercel)).toThrow(/Connect a hosted database/);
  const turso = { TURSO_DATABASE_URL: "libsql://db.example", TURSO_AUTH_TOKEN: "t" };
  expect(readConfig({ ...vercel, ...turso })).toMatchObject({
    appUrl: "https://my-app.example",
    secureCookies: true,
    databaseUrl: "libsql://db.example",
    databaseAuthToken: "t",
  });
  expect(readConfig({ ...vercel, ...turso, APP_URL: "https://own.example" }).appUrl).toBe(
    "https://own.example",
  );
});
