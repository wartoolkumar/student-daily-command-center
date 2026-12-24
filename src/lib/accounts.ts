import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, desc, eq, gt, gte, isNull, lt, or, sql } from "drizzle-orm";
import type { Database } from "@/db";
import {
  breaks,
  classes,
  courses,
  instance,
  invites,
  loginFailures,
  passwordResets,
  sessions,
  slots,
  terms,
  users,
  type User,
} from "@/db/schema";
import { hashPassword, newToken, sha256, verifyPassword } from "./secrets";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const SESSION_LENGTH = 30 * DAY;
export const INVITE_LENGTH = 7 * DAY;
export const RESET_LENGTH = DAY;
const FAILURE_WINDOW = 15 * MINUTE;
const MAX_FAILURES = 10;

export type NewAccount = { email: string; name: string; password: string; timezone: string };
export type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: string) => ({ ok: false, error }) as const;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

function isDuplicateEmail(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause) {
    if (/UNIQUE constraint failed: users\.email/.test(e.message)) return true;
  }
  return false;
}

// ---------------------------------------------------------------- Install

export async function hasAnyUser(db: Database): Promise<boolean> {
  return (await db.select({ id: users.id }).from(users).limit(1)).length > 0;
}

export async function getInstance(db: Database) {
  const [row] = await db.select().from(instance).limit(1);
  if (!row) throw new Error("The instance settings row is missing. Was the database migrated?");
  return row;
}

export async function setOpenSignup(db: Database, open: boolean): Promise<Result> {
  const result = await db
    .update(instance)
    .set({ openSignup: open })
    .where(open ? eq(instance.singleUser, false) : undefined);
  return result.rowsAffected ? ok(undefined) : fail("Turn off single-user mode first.");
}

/** Only possible with one account. Also closes sign-up. */
export async function setSingleUser(db: Database, on: boolean): Promise<Result> {
  const result = await db
    .update(instance)
    .set(on ? { singleUser: true, openSignup: false } : { singleUser: false })
    .where(on ? sql`(select count(*) from ${users}) = 1` : undefined);
  return result.rowsAffected
    ? ok(undefined)
    : fail("Single-user mode needs exactly one account. Remove the others first.");
}

// ---------------------------------------------------------------- Accounts

type Gate = "first" | "open" | "after-invite";

/**
 * Builds an insert that only happens if its gate still holds. Checking and
 * writing in one statement stops two people from using the same opening.
 */
function insertUser(db: Database, id: string, a: NewAccount, passwordHash: string, gate: Gate) {
  const condition = {
    first: sql`not exists (select 1 from users)`,
    open: sql`exists (select 1 from instance where open_signup = 1 and single_user = 0)`,
    // Follows the update that spends an invite, in the same batch.
    "after-invite": sql`changes() > 0`,
  }[gate];
  return db.run(sql`
    insert into users (id, email, name, password_hash, is_host, timezone, created_at)
    select ${id}, ${normalizeEmail(a.email)}, ${a.name.trim()}, ${passwordHash},
           ${gate === "first" ? 1 : 0}, ${a.timezone}, ${Date.now()}
    where ${condition}`);
}

export async function createFirstAccount(db: Database, a: NewAccount): Promise<Result<string>> {
  if (await hasAnyUser(db)) return fail("This install already has a host. Sign in instead.");
  const id = randomUUID();
  const result = await insertUser(db, id, a, await hashPassword(a.password), "first");
  return result.rowsAffected ? ok(id) : fail("This install already has a host. Sign in instead.");
}

export async function signUp(
  db: Database,
  a: NewAccount,
  inviteToken: string | undefined,
): Promise<Result<string>> {
  const closed = inviteToken
    ? "This invite link has expired or been used up. Ask your host for a new one."
    : "Sign-up is by invite. Ask your host for a link.";
  // Refuse before hashing, so closed installs do no expensive work for strangers.
  const allowed = inviteToken
    ? await inviteIsUsable(db, inviteToken)
    : (await getInstance(db)).openSignup;
  if (!allowed) return fail(closed);

  const id = randomUUID();
  const hash = await hashPassword(a.password);
  try {
    if (!inviteToken) {
      const result = await insertUser(db, id, a, hash, "open");
      return result.rowsAffected ? ok(id) : fail(closed);
    }
    const [, inserted] = await db.batch([
      db
        .update(invites)
        .set({ uses: sql`${invites.uses} + 1` })
        .where(and(eq(invites.tokenHash, sha256(inviteToken)), usableInvite())),
      insertUser(db, id, a, hash, "after-invite"),
    ]);
    return inserted.rowsAffected ? ok(id) : fail(closed);
  } catch (error) {
    // The batch rolls back, so a duplicate email doesn't spend the invite.
    if (isDuplicateEmail(error)) return fail("An account with this email already exists.");
    throw error;
  }
}

let decoyHash: Promise<string> | undefined;

export async function checkSignIn(
  db: Database,
  email: string,
  password: string,
): Promise<Result<string>> {
  const key = sha256(normalizeEmail(email));
  const since = Date.now() - FAILURE_WINDOW;
  const [recent] = await db
    .select({ n: count() })
    .from(loginFailures)
    .where(and(eq(loginFailures.key, key), gt(loginFailures.at, since)));
  if ((recent?.n ?? 0) >= MAX_FAILURES) {
    return fail("Too many failed attempts. Wait 15 minutes, then try again.");
  }

  const [user] = await db.select().from(users).where(eq(users.email, normalizeEmail(email)));
  // Do the same work for unknown emails, so timing doesn't reveal who has an account.
  const stored = user?.passwordHash ?? (await (decoyHash ??= hashPassword(newToken())));
  if ((await verifyPassword(password, stored)) && user) {
    await db.delete(loginFailures).where(eq(loginFailures.key, key));
    return ok(user.id);
  }
  await db.batch([
    db.delete(loginFailures).where(lt(loginFailures.at, since)),
    db.insert(loginFailures).values({ key, at: Date.now() }),
  ]);
  return fail("That email and password don't match.");
}

export async function updateProfile(
  db: Database,
  userId: string,
  values: { name: string; timezone: string },
) {
  await db.update(users).set(values).where(eq(users.id, userId));
}

/** Signs out every other device, but keeps the one making the change. */
export async function changePassword(
  db: Database,
  user: User,
  current: string,
  next: string,
  keepToken: string,
): Promise<Result> {
  if (!(await verifyPassword(current, user.passwordHash))) {
    return fail("Your current password isn't right.");
  }
  const passwordHash = await hashPassword(next);
  await db.batch([
    db.update(users).set({ passwordHash }).where(eq(users.id, user.id)),
    db
      .delete(sessions)
      .where(and(eq(sessions.userId, user.id), sql`${sessions.tokenHash} <> ${sha256(keepToken)}`)),
  ]);
  return ok(undefined);
}

export async function deleteAccount(db: Database, user: User, password: string): Promise<Result> {
  if (!(await verifyPassword(password, user.passwordHash))) {
    return fail("Your password isn't right.");
  }
  // A host can leave only when nobody else would be stranded without one.
  const result = await db
    .delete(users)
    .where(
      and(
        eq(users.id, user.id),
        or(eq(users.isHost, false), sql`(select count(*) from ${users}) = 1`),
      ),
    );
  return result.rowsAffected
    ? ok(undefined)
    : fail("You host this install for other students. Remove their accounts first.");
}

/** Everything stored about one student, without password or session data. */
export async function exportAccount(db: Database, user: User) {
  const { email, name, timezone, termWord, termsPerYear, createdAt } = user;
  const [ownTerms, ownCourses, ownSlots, ownClasses, ownBreaks] = await Promise.all([
    db.select().from(terms).where(eq(terms.userId, user.id)),
    db.select().from(courses).where(eq(courses.userId, user.id)),
    db.select().from(slots).where(eq(slots.userId, user.id)),
    db.select().from(classes).where(eq(classes.userId, user.id)),
    db.select().from(breaks).where(eq(breaks.userId, user.id)),
  ]);
  const withoutUser = <T extends { userId: string }>(rows: T[]) =>
    rows.map(({ userId: _userId, ...row }) => row);
  return {
    format: "student-command-center-export",
    version: 2,
    exportedAt: new Date().toISOString(),
    account: {
      email,
      name,
      timezone,
      termWord,
      termsPerYear,
      createdAt: new Date(createdAt).toISOString(),
    },
    terms: withoutUser(ownTerms),
    courses: withoutUser(ownCourses),
    timetable: withoutUser(ownSlots),
    classes: withoutUser(ownClasses),
    breaks: withoutUser(ownBreaks),
  };
}

// ---------------------------------------------------------------- Sessions

export async function createSession(db: Database, userId: string) {
  const token = newToken();
  const now = Date.now();
  const expiresAt = now + SESSION_LENGTH;
  await db.batch([
    db.delete(sessions).where(lt(sessions.expiresAt, now)),
    db.insert(sessions).values({ tokenHash: sha256(token), userId, expiresAt, createdAt: now }),
  ]);
  return { token, expiresAt };
}

export async function findSessionUser(db: Database, token: string): Promise<User | null> {
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, Date.now())));
  return row?.user ?? null;
}

export async function endSession(db: Database, token: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
}

// ---------------------------------------------------------------- Host tools

const usableInvite = () =>
  and(
    lt(invites.uses, invites.maxUses),
    gt(invites.expiresAt, Date.now()),
    isNull(invites.revokedAt),
    sql`(select single_user from instance) = 0`,
  );

export async function inviteIsUsable(db: Database, token: string): Promise<boolean> {
  const rows = await db
    .select({ id: invites.id })
    .from(invites)
    .where(and(eq(invites.tokenHash, sha256(token)), usableInvite()));
  return rows.length > 0;
}

export async function createInvite(
  db: Database,
  values: { label: string; maxUses: number },
): Promise<Result<string>> {
  if ((await getInstance(db)).singleUser) return fail("Turn off single-user mode first.");
  const token = newToken();
  const now = Date.now();
  await db.insert(invites).values({
    id: randomUUID(),
    tokenHash: sha256(token),
    ...values,
    expiresAt: now + INVITE_LENGTH,
    createdAt: now,
  });
  return ok(token);
}

export async function listInvites(db: Database) {
  return db
    .select()
    .from(invites)
    .where(
      and(
        isNull(invites.revokedAt),
        gte(invites.expiresAt, Date.now()),
        lt(invites.uses, invites.maxUses),
      ),
    )
    .orderBy(desc(invites.createdAt));
}

export async function revokeInvite(db: Database, id: string) {
  await db.update(invites).set({ revokedAt: Date.now() }).where(eq(invites.id, id));
}

/** Account details only. The host never gets another student's terms or attendance. */
export async function listAccounts(db: Database) {
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      isHost: users.isHost,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(users.createdAt);
}

export async function removeAccount(db: Database, id: string): Promise<Result> {
  const result = await db.delete(users).where(and(eq(users.id, id), eq(users.isHost, false)));
  return result.rowsAffected ? ok(undefined) : fail("That account can't be removed.");
}

export async function createReset(db: Database, userId: string): Promise<Result<string>> {
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId));
  if (!user) return fail("That account no longer exists.");
  const token = newToken();
  const now = Date.now();
  // A new link replaces any earlier one.
  await db.batch([
    db.delete(passwordResets).where(eq(passwordResets.userId, userId)),
    db
      .insert(passwordResets)
      .values({ tokenHash: sha256(token), userId, expiresAt: now + RESET_LENGTH, createdAt: now }),
  ]);
  return ok(token);
}

const usableReset = (token: string) =>
  and(
    eq(passwordResets.tokenHash, sha256(token)),
    isNull(passwordResets.usedAt),
    gt(passwordResets.expiresAt, Date.now()),
  );

export async function resetIsUsable(db: Database, token: string): Promise<boolean> {
  return (await db.select().from(passwordResets).where(usableReset(token))).length > 0;
}

export async function resetPassword(
  db: Database,
  token: string,
  password: string,
): Promise<Result> {
  const expired = fail("This reset link has expired or been used. Ask your host for a new one.");
  const [reset] = await db.select().from(passwordResets).where(usableReset(token));
  if (!reset) return expired;
  const passwordHash = await hashPassword(password);
  const [, updated] = await db.batch([
    db.update(passwordResets).set({ usedAt: Date.now() }).where(usableReset(token)),
    db
      .update(users)
      .set({ passwordHash })
      .where(and(eq(users.id, reset.userId), sql`changes() > 0`)),
    db.delete(sessions).where(eq(sessions.userId, reset.userId)),
  ]);
  return updated.rowsAffected ? ok(undefined) : expired;
}
