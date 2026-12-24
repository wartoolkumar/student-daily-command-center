import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { Database } from "@/db";
import {
  breaks,
  classes,
  courses,
  slots,
  terms,
  undos,
  type Break,
  type ClassRow,
  type Course,
  type Mark,
  type Slot,
  type Term,
} from "@/db/schema";
import { summarise, type Limits } from "./attendance";
import { addDays, weekdayOf, weeksBetween } from "./dates";
import type { BulkInput, CourseInput, OneClassInput, SlotInput } from "./forms";

/** How far ahead classes are laid out when a term has no end date. */
const AHEAD_DAYS = 84;
const REFRESH_DAYS = 56;
const UNDO_LENGTH = 10 * 60_000;
const UNDOS_KEPT = 5;

type Statement = BatchItem<"sqlite">;
async function runAll(db: Database, statements: Statement[]) {
  if (statements.length) await db.batch(statements as [Statement, ...Statement[]]);
}

const mine = (userId: string, id: string) => and(eq(courses.id, id), eq(courses.userId, userId));

// ---------------------------------------------------------------- Laying out classes

/** The dates one timetable slot falls on, from `from` to `until` inclusive. */
export function slotDates(
  slot: Pick<Slot, "weekday" | "weeks">,
  weekAStart: string,
  from: string,
  until: string,
): string[] {
  const dates: string[] = [];
  let date = addDays(from, (slot.weekday - weekdayOf(from) + 7) % 7);
  for (; date <= until; date = addDays(date, 7)) {
    const inWeekA = Math.abs(weeksBetween(weekAStart, date)) % 2 === 0;
    if (slot.weeks === "every" || (slot.weeks === "a") === inWeekA) dates.push(date);
  }
  return dates;
}

const latest = (...dates: (string | null)[]) => dates.filter((d) => d !== null).sort().at(-1)!;

/** A timetable class nobody has marked, moved or cancelled, so it's safe to lay out again. */
const untouched = () =>
  and(
    isNotNull(classes.slotId),
    isNull(classes.mark),
    isNull(classes.movedFrom),
    eq(classes.cancelled, false),
  );

function layOut(db: Database, term: Term, course: Course, slot: Slot, until: string): Statement[] {
  const from = latest(term.startDate, course.trackFrom, slot.fromDate);
  const rows = slotDates(slot, term.weekADate ?? term.startDate, from, until).map((date) => ({
    id: randomUUID(),
    userId: slot.userId,
    courseId: slot.courseId,
    slotId: slot.id,
    slotDate: date,
    date,
    startTime: slot.startTime,
    endTime: slot.endTime,
    room: slot.room,
  }));
  const statements: Statement[] = [];
  for (let i = 0; i < rows.length; i += 100) {
    statements.push(
      db
        .insert(classes)
        .values(rows.slice(i, i + 100))
        // A class that was marked, moved or cancelled is already there, so keep it.
        .onConflictDoNothing(),
    );
  }
  return statements;
}

/**
 * Rebuilds the untouched classes of a term after its dates, a course or the
 * timetable changed. Classes from before a slot's own start date stay as they are.
 */
export async function layOutTerm(db: Database, userId: string, termId: string, today: string) {
  const [term] = await db
    .select()
    .from(terms)
    .where(and(eq(terms.id, termId), eq(terms.userId, userId)));
  if (!term) return;
  const until = term.endDate ?? latest(addDays(today, AHEAD_DAYS), term.startDate);
  const rows = await db
    .select({ slot: slots, course: courses })
    .from(slots)
    .innerJoin(courses, eq(courses.id, slots.courseId))
    .where(and(eq(courses.termId, termId), eq(courses.userId, userId)));
  const inTerm = db.select({ id: courses.id }).from(courses).where(eq(courses.termId, termId));

  await runAll(db, [
    // Outside the term, or before the student began tracking the course.
    db.delete(classes).where(
      and(
        inArray(classes.courseId, inTerm),
        untouched(),
        sql`(${classes.date} < ${term.startDate} or ${classes.date} > ${until}
             or ${classes.date} < (select track_from from courses c where c.id = ${classes.courseId}))`,
      ),
    ),
    ...rows.flatMap(({ slot, course }) => [
      db
        .delete(classes)
        .where(and(eq(classes.slotId, slot.id), untouched(), gte(classes.date, slot.fromDate))),
      ...layOut(db, term, course, slot, until),
    ]),
    db
      .update(terms)
      .set({ laidOutUntil: term.endDate ? null : until })
      .where(eq(terms.id, termId)),
  ]);
}

/** Keeps an open-ended term laid out far enough ahead. Cheap when nothing is due. */
export async function extendTerm(db: Database, term: Term, today: string) {
  if (term.endDate || !term.laidOutUntil) return;
  if (term.laidOutUntil < addDays(today, REFRESH_DAYS)) {
    await layOutTerm(db, term.userId, term.id, today);
  }
}

// ---------------------------------------------------------------- Courses

export async function listCourses(db: Database, userId: string, termId: string) {
  return db
    .select()
    .from(courses)
    .where(and(eq(courses.userId, userId), eq(courses.termId, termId)))
    .orderBy(asc(courses.name));
}

export async function getCourse(db: Database, userId: string, id: string) {
  const [course] = await db.select().from(courses).where(mine(userId, id));
  return course ?? null;
}

export async function addCourse(db: Database, userId: string, termId: string, name: string) {
  const id = randomUUID();
  const result = await db.run(sql`
    insert into courses (id, user_id, term_id, name, created_at)
    select ${id}, ${userId}, id, ${name}, ${Date.now()} from terms
    where id = ${termId} and user_id = ${userId}`);
  return result.rowsAffected ? id : null;
}

/** Returns a message if the combination isn't possible. */
export async function updateCourse(
  db: Database,
  userId: string,
  id: string,
  input: CourseInput,
  today: string,
): Promise<string | null> {
  const course = await getCourse(db, userId, id);
  if (!course) return "That course no longer exists.";
  if (input.combinedWithId) {
    const all = await listCourses(db, userId, course.termId);
    const other = all.find((c) => c.id === input.combinedWithId);
    if (!other || other.id === id) return "Choose another course from this term.";
    // Groups have one main course, so that its rules are the ones that apply.
    if (other.combinedWithId) return `${other.name} is already combined with another course.`;
    if (all.some((c) => c.combinedWithId === id)) {
      return "Other courses are combined with this one. Separate them first.";
    }
  }
  await db.update(courses).set(input).where(mine(userId, id));
  if (input.trackFrom !== course.trackFrom) await layOutTerm(db, userId, course.termId, today);
  return null;
}

export async function setCourseHidden(db: Database, userId: string, id: string, hidden: boolean) {
  await db
    .update(courses)
    .set({ hiddenAt: hidden ? Date.now() : null })
    .where(mine(userId, id));
}

export async function deleteCourse(db: Database, userId: string, id: string) {
  await db.delete(courses).where(mine(userId, id));
}

// ---------------------------------------------------------------- Timetable

export async function listSlots(db: Database, userId: string, termId: string) {
  return db
    .select({ slot: slots, courseName: courses.name, hiddenAt: courses.hiddenAt })
    .from(slots)
    .innerJoin(courses, eq(courses.id, slots.courseId))
    .where(and(eq(slots.userId, userId), eq(courses.termId, termId)))
    .orderBy(asc(slots.weekday), asc(slots.startTime));
}

export async function getSlot(db: Database, userId: string, id: string) {
  const [slot] = await db
    .select()
    .from(slots)
    .where(and(eq(slots.id, id), eq(slots.userId, userId)));
  return slot ?? null;
}

export async function addSlot(
  db: Database,
  userId: string,
  courseId: string,
  input: SlotInput,
  today: string,
): Promise<boolean> {
  const course = await getCourse(db, userId, courseId);
  if (!course) return false;
  await db
    .insert(slots)
    .values({ id: randomUUID(), userId, courseId, ...input, createdAt: Date.now() });
  await layOutTerm(db, userId, course.termId, today);
  return true;
}

export async function updateSlot(
  db: Database,
  userId: string,
  id: string,
  input: SlotInput,
  today: string,
): Promise<boolean> {
  const slot = await getSlot(db, userId, id);
  const course = slot && (await getCourse(db, userId, slot.courseId));
  if (!course) return false;
  await db.update(slots).set(input).where(eq(slots.id, id));
  await layOutTerm(db, userId, course.termId, today);
  return true;
}

/** Removes untouched classes from `from` on. Earlier and marked ones stay in the record. */
export async function deleteSlot(db: Database, userId: string, id: string, from: string) {
  if (!(await getSlot(db, userId, id))) return;
  await runAll(db, [
    db.delete(classes).where(and(eq(classes.slotId, id), untouched(), gte(classes.date, from))),
    db.delete(slots).where(eq(slots.id, id)),
  ]);
}

// ---------------------------------------------------------------- Holidays and exam weeks

export async function listBreaks(db: Database, userId: string, termId: string) {
  return db
    .select()
    .from(breaks)
    .where(and(eq(breaks.userId, userId), eq(breaks.termId, termId)))
    .orderBy(asc(breaks.startDate));
}

export async function addBreak(
  db: Database,
  userId: string,
  termId: string,
  values: { name: string; startDate: string; endDate: string },
): Promise<boolean> {
  const result = await db.run(sql`
    insert into breaks (id, user_id, term_id, name, start_date, end_date)
    select ${randomUUID()}, ${userId}, id, ${values.name}, ${values.startDate}, ${values.endDate}
    from terms where id = ${termId} and user_id = ${userId}`);
  return result.rowsAffected > 0;
}

export async function deleteBreak(db: Database, userId: string, id: string) {
  await db.delete(breaks).where(and(eq(breaks.id, id), eq(breaks.userId, userId)));
}

/** The holiday that stops a class, if any. Extra and moved classes were put there on purpose. */
export function breakFor(row: ClassRow, all: Break[]): Break | null {
  if (!row.slotDate || row.movedFrom) return null;
  return all.find((b) => b.startDate <= row.date && row.date <= b.endDate) ?? null;
}

// ---------------------------------------------------------------- Classes

const myClass = (userId: string, id: string) => and(eq(classes.id, id), eq(classes.userId, userId));

export async function getClass(db: Database, userId: string, id: string) {
  const [row] = await db
    .select({ row: classes, course: courses })
    .from(classes)
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(myClass(userId, id));
  return row ?? null;
}

export async function addExtraClass(
  db: Database,
  userId: string,
  courseId: string,
  input: OneClassInput,
): Promise<boolean> {
  if (!(await getCourse(db, userId, courseId))) return false;
  await db.insert(classes).values({ id: randomUUID(), userId, courseId, ...input });
  return true;
}

export async function moveClass(db: Database, userId: string, id: string, input: OneClassInput) {
  const result = await db
    .update(classes)
    .set({ ...input, movedFrom: sql`coalesce(${classes.movedFrom}, ${classes.date})` })
    .where(myClass(userId, id));
  return result.rowsAffected > 0;
}

export async function setCancelled(db: Database, userId: string, id: string, cancelled: boolean) {
  await db.update(classes).set({ cancelled }).where(myClass(userId, id));
}

/** Only extras can be deleted. A timetable class is cancelled instead. */
export async function deleteExtraClass(db: Database, userId: string, id: string) {
  await db.delete(classes).where(and(myClass(userId, id), isNull(classes.slotDate)));
}

// ---------------------------------------------------------------- Marking and undo

async function applyMark(
  db: Database,
  userId: string,
  rows: Pick<ClassRow, "id" | "mark">[],
  mark: Mark | null,
  label: (count: number) => string,
) {
  const changing = rows.filter((r) => r.mark !== mark);
  if (changing.length === 0) return 0;
  const ids = changing.map((r) => r.id);
  await runAll(db, [
    db.insert(undos).values({
      id: randomUUID(),
      userId,
      label: label(changing.length),
      setTo: mark,
      before: changing.map((r) => [r.id, r.mark]),
      createdAt: Date.now(),
    }),
    db
      .update(classes)
      .set({ mark })
      .where(and(eq(classes.userId, userId), inArray(classes.id, ids))),
    db.delete(undos).where(
      and(
        eq(undos.userId, userId),
        sql`${undos.id} not in (select id from undos where user_id = ${userId}
            order by created_at desc, rowid desc limit ${UNDOS_KEPT})`,
      ),
    ),
  ]);
  return changing.length;
}

export const MARK_NAMES: Record<Mark, string> = {
  present: "present",
  absent: "absent",
  late: "late",
  medical: "medical leave",
  on_duty: "on-duty leave",
};

export async function markClass(db: Database, userId: string, id: string, mark: Mark | null) {
  const found = await getClass(db, userId, id);
  if (!found) return;
  const { row, course } = found;
  await applyMark(db, userId, [row], mark, () =>
    mark ? `Marked ${course.name} ${MARK_NAMES[mark]}.` : `Cleared the mark for ${course.name}.`,
  );
}

/** Marks classes in a date range. Leaves existing marks alone unless told to replace them. */
export async function bulkMark(db: Database, userId: string, termId: string, input: BulkInput) {
  const [found, holidays] = await Promise.all([
    db
      .select({ row: classes })
      .from(classes)
      .innerJoin(courses, eq(courses.id, classes.courseId))
      .where(
        and(
          eq(classes.userId, userId),
          eq(courses.termId, termId),
          isNull(courses.hiddenAt),
          input.courseId ? eq(courses.id, input.courseId) : undefined,
          gte(classes.date, input.startDate),
          lte(classes.date, input.endDate),
          eq(classes.cancelled, false),
        ),
      ),
    listBreaks(db, userId, termId),
  ]);
  const mark = input.mark === "clear" ? null : input.mark;
  const rows = found
    .map(({ row }) => row)
    .filter((row) => !breakFor(row, holidays))
    .filter((row) => input.replace || mark === null || row.mark === null);
  return applyMark(db, userId, rows, mark, (n) => {
    const what = n === 1 ? "1 class" : `${n} classes`;
    return mark ? `Marked ${what} ${MARK_NAMES[mark]}.` : `Cleared ${what}.`;
  });
}

export async function latestUndo(db: Database, userId: string) {
  const [undo] = await db
    .select({ id: undos.id, label: undos.label })
    .from(undos)
    .where(and(eq(undos.userId, userId), gt(undos.createdAt, Date.now() - UNDO_LENGTH)))
    .orderBy(desc(undos.createdAt), desc(sql`rowid`))
    .limit(1);
  return undo ?? null;
}

/** Puts marks back, except on classes that were marked again since. */
export async function undoMarks(db: Database, userId: string, id: string) {
  const [undo] = await db
    .select()
    .from(undos)
    .where(and(eq(undos.id, id), eq(undos.userId, userId)));
  if (!undo) return;
  const byMark = new Map<Mark | null, string[]>();
  for (const [classId, mark] of undo.before) {
    byMark.set(mark, [...(byMark.get(mark) ?? []), classId]);
  }
  // Group by the old mark first, so that no class is matched twice.
  const all = [...byMark];
  await runAll(db, [
    ...all.map(([mark, ids]) =>
      db
        .update(classes)
        .set({ mark })
        .where(
          and(
            eq(classes.userId, userId),
            inArray(classes.id, ids),
            undo.setTo ? eq(classes.mark, undo.setTo) : isNull(classes.mark),
          ),
        ),
    ),
    db.delete(undos).where(eq(undos.id, id)),
  ]);
}

// ---------------------------------------------------------------- Reading a term

/** Everything the pages need about one term, with attendance worked out. */
export async function loadTerm(
  db: Database,
  userId: string,
  term: Term,
  now: { date: string; time: string },
) {
  await extendTerm(db, term, now.date);
  const [allCourses, rows, holidays] = await Promise.all([
    listCourses(db, userId, term.id),
    db
      .select({ row: classes })
      .from(classes)
      .innerJoin(courses, eq(courses.id, classes.courseId))
      .where(and(eq(classes.userId, userId), eq(courses.termId, term.id)))
      .orderBy(asc(classes.date), asc(classes.startTime)),
    listBreaks(db, userId, term.id),
  ]);
  const list = rows.map(({ row }) => row);
  const active = allCourses.filter((c) => !c.hiddenAt);
  const activeIds = new Set(active.map((c) => c.id));
  const isDue = (row: ClassRow) =>
    row.date < now.date ||
    (row.date === now.date && (row.startTime <= now.time || row.mark !== null));
  const counts = (row: ClassRow) => !row.cancelled && !breakFor(row, holidays);
  // If the main course of a group is hidden, the others stand on their own.
  const groupOf = (c: Course) =>
    c.combinedWithId && activeIds.has(c.combinedWithId) ? c.combinedWithId : c.id;

  const limitsOf = (id: string): Limits => limitsFor(active.find((c) => c.id === id)!, term);
  const summaries = summarise(
    active.map((c) => ({
      id: c.id,
      group: groupOf(c),
      weight: c.weight,
      plannedTotal: c.plannedTotal,
      before: {
        held: c.heldBefore,
        attended: c.attendedBefore,
        medical: c.medicalBefore,
        onDuty: c.onDutyBefore,
        lates: c.latesBefore,
      },
      classes: list
        .filter((row) => row.courseId === c.id && counts(row))
        .map((row) => ({
          at: `${row.date} ${row.startTime}`,
          due: isDue(row),
          mark: row.mark,
        })),
    })),
    term,
    limitsOf,
    term.endDate !== null,
  );

  return {
    term,
    courses: allCourses,
    active,
    classes: list.filter((row) => activeIds.has(row.courseId)),
    allClasses: list,
    breaks: holidays,
    summaryOf: (c: Course) => summaries.get(groupOf(c)) ?? null,
    limitsOf: (c: Course) => limitsOf(groupOf(c)),
    groupOf,
    pending: list.filter(
      (row) => activeIds.has(row.courseId) && counts(row) && isDue(row) && !row.mark,
    ),
  };
}
export type LoadedTerm = Awaited<ReturnType<typeof loadTerm>>;

function limitsFor(course: Course, term: Term): Limits {
  return {
    minPercent: course.minPercent ?? term.minPercent,
    maxAbsences: { term: term.maxAbsences, none: null, own: course.maxAbsences }[
      course.absenceLimit
    ],
  };
}
