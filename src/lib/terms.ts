import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { Database } from "@/db";
import { terms, users, type Term } from "@/db/schema";
import type { TermInput } from "./forms";

export async function listTerms(db: Database, userId: string) {
  return db.select().from(terms).where(eq(terms.userId, userId)).orderBy(desc(terms.startDate));
}

// Every query takes the user's id, so one student can never reach another's term.
const own = (userId: string, id: string) => and(eq(terms.id, id), eq(terms.userId, userId));

export async function getTerm(db: Database, userId: string, id: string) {
  const [term] = await db.select().from(terms).where(own(userId, id));
  return term ?? null;
}

export async function createTerm(db: Database, userId: string, input: TermInput) {
  const id = randomUUID();
  await db.insert(terms).values({ id, userId, ...input, createdAt: Date.now() });
  return id;
}

export async function updateTerm(db: Database, userId: string, id: string, input: TermInput) {
  return (await db.update(terms).set(input).where(own(userId, id))).rowsAffected > 0;
}

export async function setTermArchived(db: Database, userId: string, id: string, on: boolean) {
  await db
    .update(terms)
    .set({ archivedAt: on ? Date.now() : null })
    .where(own(userId, id));
}

export async function deleteTerm(db: Database, userId: string, id: string) {
  await db.delete(terms).where(own(userId, id));
}

export async function setAcademicStructure(
  db: Database,
  userId: string,
  values: { termWord: string; termsPerYear: number },
) {
  await db.update(users).set(values).where(eq(users.id, userId));
}

/** The term to show when none is asked for: today's, then the next, then the last. */
export function chooseTerm(all: Term[], today: string, asked?: string): Term | null {
  const active = all.filter((t) => !t.archivedAt);
  const byStart = [...active].sort((a, b) => a.startDate.localeCompare(b.startDate));
  return (
    all.find((t) => t.id === asked) ??
    currentTerm(all, today) ??
    byStart.find((t) => t.startDate > today) ??
    byStart.at(-1) ??
    null
  );
}

/** The latest-starting active term that includes today. */
export function currentTerm(all: Term[], today: string): Term | null {
  return (
    all
      .filter((t) => !t.archivedAt && t.startDate <= today && (!t.endDate || t.endDate >= today))
      .sort((a, b) => b.startDate.localeCompare(a.startDate))[0] ?? null
  );
}
