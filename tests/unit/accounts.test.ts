import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { migrateDatabase, openDatabase, type Database } from "@/db";
import { users } from "@/db/schema";
import * as a from "@/lib/accounts";
import { createTerm, getTerm, updateTerm } from "@/lib/terms";
import { parseForm, termForm } from "@/lib/forms";

let folder: string;
let db: Database;
const person = (n: string) => ({
  email: `${n}@Example.com `,
  name: n,
  password: `password-of-${n}`,
  timezone: "UTC",
});
const value = <T>(result: a.Result<T>): T => {
  if (!result.ok) throw new Error(result.error);
  return result.value;
};
const userById = async (id: string) => (await db.select().from(users)).find((u) => u.id === id)!;

async function dropEverything() {
  const { rows } = await db.$client.execute(
    "select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like 'libsql_%'",
  );
  await db.$client.migrate(rows.map((row) => `drop table "${row.name}"`));
}

beforeEach(async () => {
  folder = mkdtempSync(path.join(tmpdir(), "sdcc-"));
  // Set TEST_DATABASE_URL to run these against an empty libSQL server instead.
  const url = process.env.TEST_DATABASE_URL ?? `file:${folder}/nested/app.db`;
  db = openDatabase(url);
  if (process.env.TEST_DATABASE_URL) await dropEverything();
  await Promise.all([migrateDatabase(db, url), migrateDatabase(openDatabase(url), url)]);
  await migrateDatabase(db, url); // A restart must not fail or repeat anything.
});
afterEach(() => {
  vi.useRealTimers();
  db.$client.close();
  rmSync(folder, { recursive: true });
});

test("only one of two simultaneous setups becomes the host", async () => {
  const results = await Promise.all([
    a.createFirstAccount(db, person("ann")),
    a.createFirstAccount(db, person("bob")),
  ]);
  expect(results.filter((r) => r.ok)).toHaveLength(1);
  const all = await a.listAccounts(db);
  expect(all).toHaveLength(1);
  expect(all[0]!.isHost).toBe(true);
});

test("sign-up is closed without an invite and open when the host opens it", async () => {
  await a.createFirstAccount(db, person("host"));
  expect((await a.signUp(db, person("ann"), undefined)).ok).toBe(false);
  await a.setOpenSignup(db, true);
  const id = value(await a.signUp(db, person("ann"), undefined));
  expect((await userById(id)).isHost).toBe(false);
});

test("an invite admits exactly as many people as it allows", async () => {
  await a.createFirstAccount(db, person("host"));
  const token = value(await a.createInvite(db, { label: "class", maxUses: 2 }));
  const results = await Promise.all(["a", "b", "c", "d"].map((n) => a.signUp(db, person(n), token)));
  expect(results.filter((r) => r.ok)).toHaveLength(2);
  expect(await a.listAccounts(db)).toHaveLength(3);
});

test("a duplicate email doesn't spend the invite", async () => {
  await a.createFirstAccount(db, person("host"));
  const token = value(await a.createInvite(db, { label: "one", maxUses: 1 }));
  const duplicate = await a.signUp(db, { ...person("x"), email: "HOST@example.com" }, token);
  expect(duplicate).toEqual({ ok: false, error: "An account with this email already exists." });
  expect((await a.signUp(db, person("ann"), token)).ok).toBe(true);
});

test("expired and cancelled invites are refused", async () => {
  await a.createFirstAccount(db, person("host"));
  const cancelled = value(await a.createInvite(db, { label: "one", maxUses: 1 }));
  await a.revokeInvite(db, (await a.listInvites(db))[0]!.id);
  expect((await a.signUp(db, person("ann"), cancelled)).ok).toBe(false);
  const expiring = value(await a.createInvite(db, { label: "two", maxUses: 1 }));
  vi.useFakeTimers({ now: Date.now() + a.INVITE_LENGTH + 1000, toFake: ["Date"] });
  expect((await a.signUp(db, person("ann"), expiring)).ok).toBe(false);
});

test("sign-in ignores email case, and pauses after ten failures", async () => {
  const id = value(await a.createFirstAccount(db, person("host")));
  expect(value(await a.checkSignIn(db, " HOST@example.COM", "password-of-host"))).toBe(id);
  for (let i = 0; i < 10; i++) {
    expect((await a.checkSignIn(db, "host@example.com", "wrong")).ok).toBe(false);
  }
  const paused = await a.checkSignIn(db, "host@example.com", "password-of-host");
  expect(paused).toMatchObject({ ok: false, error: expect.stringContaining("Too many") });
  vi.useFakeTimers({ now: Date.now() + 16 * 60_000, toFake: ["Date"] });
  expect((await a.checkSignIn(db, "host@example.com", "password-of-host")).ok).toBe(true);
}, 30_000);

test("sessions end on expiry, sign-out and password change elsewhere", async () => {
  const id = value(await a.createFirstAccount(db, person("host")));
  const here = await a.createSession(db, id);
  const there = await a.createSession(db, id);
  const user = await userById(id);
  expect((await a.changePassword(db, user, "wrong", "new-password-1", here.token)).ok).toBe(false);
  expect(
    (await a.changePassword(db, user, "password-of-host", "new-password-1", here.token)).ok,
  ).toBe(true);
  expect(await a.findSessionUser(db, there.token)).toBeNull();
  expect((await a.findSessionUser(db, here.token))?.id).toBe(id);
  await a.endSession(db, here.token);
  expect(await a.findSessionUser(db, here.token)).toBeNull();
  const last = await a.createSession(db, id);
  vi.useFakeTimers({ now: last.expiresAt + 1, toFake: ["Date"] });
  expect(await a.findSessionUser(db, last.token)).toBeNull();
});

test("a reset link works once, and signs out every device", async () => {
  const id = value(await a.createFirstAccount(db, person("host")));
  const session = await a.createSession(db, id);
  const replaced = value(await a.createReset(db, id));
  const token = value(await a.createReset(db, id));
  expect((await a.resetPassword(db, replaced, "another-one-1")).ok).toBe(false);
  const both = await Promise.all([
    a.resetPassword(db, token, "first-choice-1"),
    a.resetPassword(db, token, "second-choice-1"),
  ]);
  expect(both.filter((r) => r.ok)).toHaveLength(1);
  expect(await a.findSessionUser(db, session.token)).toBeNull();
  const winner = both[0].ok ? "first-choice-1" : "second-choice-1";
  expect((await a.checkSignIn(db, "host@example.com", winner)).ok).toBe(true);
});

test("single-user mode needs one account and closes every way in", async () => {
  await a.createFirstAccount(db, person("host"));
  const token = value(await a.createInvite(db, { label: "x", maxUses: 5 }));
  const ann = value(await a.signUp(db, person("ann"), token));
  expect((await a.setSingleUser(db, true)).ok).toBe(false);
  expect((await a.removeAccount(db, ann)).ok).toBe(true);
  expect((await a.setSingleUser(db, true)).ok).toBe(true);
  expect((await a.signUp(db, person("bob"), token)).ok).toBe(false);
  expect((await a.setOpenSignup(db, true)).ok).toBe(false);
  expect((await a.createInvite(db, { label: "y", maxUses: 1 })).ok).toBe(false);
});

const termInput = (over: Record<string, string> = {}) => {
  const form = new FormData();
  const all = {
    name: "Term A",
    startDate: "2030-01-10",
    endDate: "",
    minPercent: "66.67",
    maxAbsences: "",
    medicalRule: "excluded",
    onDutyRule: "present",
    medicalCap: "0",
    onDutyCap: "",
    latesPerAbsence: "3",
    ...over,
  };
  for (const [k, v] of Object.entries(all)) form.set(k, v);
  return parseForm(termForm, form);
};

test("students can't read or change each other's terms, and deletion removes them", async () => {
  await a.createFirstAccount(db, person("host"));
  await a.setOpenSignup(db, true);
  const ann = value(await a.signUp(db, person("ann"), undefined));
  const bob = value(await a.signUp(db, person("bob"), undefined));
  const input = termInput().data!;
  const term = await createTerm(db, ann, input);
  expect(await getTerm(db, bob, term)).toBeNull();
  expect(await updateTerm(db, bob, term, { ...input, name: "taken" })).toBe(false);
  expect(await getTerm(db, ann, term)).toMatchObject({
    name: "Term A",
    endDate: null,
    maxAbsences: null,
    medicalCap: 0,
    minPercent: 66.67,
  });
  const exported = await a.exportAccount(db, await userById(ann));
  expect(exported.terms).toHaveLength(1);
  expect(JSON.stringify(exported)).not.toMatch(/scrypt|passwordHash/);
  const host = (await db.select().from(users)).find((u) => u.isHost)!;
  expect((await a.deleteAccount(db, host, "password-of-host")).ok).toBe(false);
  expect((await a.deleteAccount(db, await userById(ann), "password-of-ann")).ok).toBe(true);
  expect(await getTerm(db, ann, term)).toBeNull();
});

test("term forms explain what is wrong with each field", () => {
  expect(termInput({ minPercent: "" }).state?.fields?.minPercent).toMatch(/college's minimum/);
  expect(termInput({ minPercent: "101" }).state?.fields?.minPercent).toBe("Enter 100 or less.");
  expect(termInput({ maxAbsences: "2.5" }).state?.fields?.maxAbsences).toBe("Enter a whole number.");
  expect(termInput({ endDate: "2030-02-30" }).state?.fields?.endDate).toBe("Enter a valid date.");
  expect(termInput({ endDate: "2030-01-09" }).state?.fields?.endDate).toMatch(/on or after/);
});
