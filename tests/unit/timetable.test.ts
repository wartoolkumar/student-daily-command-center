import { afterEach, beforeEach, expect, test } from "vitest";
import type { Database } from "@/db";
import type { Term } from "@/db/schema";
import { createFirstAccount, setOpenSignup, signUp } from "@/lib/accounts";
import { addDays, weekdayOf, weeksBetween } from "@/lib/dates";
import { courseForm, parseForm, type CourseInput, type TermInput } from "@/lib/forms";
import { chooseTerm, createTerm, getTerm, updateTerm } from "@/lib/terms";
import * as t from "@/lib/timetable";
import { emptyDatabase } from "./database";

let store: Awaited<ReturnType<typeof emptyDatabase>>;
let db: Database;
let user: string;
let term: Term;

// 2030-01-07 is a Monday, and the term runs for four whole weeks.
const termInput: TermInput = {
  name: "Term A",
  startDate: "2030-01-07",
  endDate: "2030-02-03",
  minPercent: 75,
  maxAbsences: null,
  medicalRule: "excluded",
  onDutyRule: "present",
  medicalCap: null,
  onDutyCap: null,
  latesPerAbsence: null,
  weekADate: null,
};
const monday9 = {
  weekday: 1,
  startTime: "09:00",
  endTime: "10:00",
  room: null,
  weeks: "every" as const,
  fromDate: "2030-01-07",
};
const TODAY = "2030-01-07";

const load = (date = TODAY, time = "00:00") => t.loadTerm(db, user, term, { date, time });
const dates = async () => (await load()).allClasses.map((c) => c.date);

function courseInput(over: Record<string, string> = {}) {
  const form = new FormData();
  const all = {
    name: "History",
    weight: "1",
    minPercent: "",
    absenceLimit: "term",
    maxAbsences: "",
    combinedWithId: "",
    plannedTotal: "",
    trackFrom: "",
    heldBefore: "",
    attendedBefore: "",
    medicalBefore: "",
    onDutyBefore: "",
    latesBefore: "",
    ...over,
  };
  for (const [k, v] of Object.entries(all)) form.set(k, v);
  return parseForm(courseForm, form);
}

beforeEach(async () => {
  store = await emptyDatabase();
  db = store.db;
  const made = await createFirstAccount(db, {
    email: "h@example.com",
    name: "H",
    password: "long-password",
    timezone: "UTC",
  });
  if (!made.ok) throw new Error(made.error);
  user = made.value;
  term = (await getTerm(db, user, await createTerm(db, user, termInput)))!;
});
afterEach(() => store.close());

test("dates: weekdays, and weeks that start on Monday", () => {
  expect(weekdayOf("2030-01-07")).toBe(1);
  expect(weekdayOf("2030-01-13")).toBe(7);
  expect(weekdayOf("1969-12-28")).toBe(7);
  expect(addDays("2028-02-28", 2)).toBe("2028-03-01");
  expect(weeksBetween("2030-01-13", "2030-01-14")).toBe(1);
  expect(weeksBetween("2030-01-07", "2030-01-13")).toBe(0);
});

test("a weekly class appears every week of the term, and alternate weeks split them", async () => {
  const course = (await t.addCourse(db, user, term.id, "History"))!;
  await t.addSlot(db, user, course, monday9, TODAY);
  expect(await dates()).toEqual(["2030-01-07", "2030-01-14", "2030-01-21", "2030-01-28"]);
  const all = ["2030-01-07", "2030-01-28"] as const;
  expect(t.slotDates({ weekday: 1, weeks: "a" }, TODAY, ...all)).toEqual(["2030-01-07", "2030-01-21"]);
  expect(t.slotDates({ weekday: 1, weeks: "b" }, TODAY, ...all)).toEqual(["2030-01-14", "2030-01-28"]);
  // Choosing another Week A swaps them, even if it is before the dates in question.
  expect(t.slotDates({ weekday: 1, weeks: "a" }, "2029-12-31", ...all)).toEqual([
    "2030-01-14",
    "2030-01-28",
  ]);
});

test("changing a slot from a date keeps earlier classes, marks and moves", async () => {
  const course = (await t.addCourse(db, user, term.id, "History"))!;
  await t.addSlot(db, user, course, monday9, TODAY);
  const [first, second, third] = (await load()).allClasses;
  await t.markClass(db, user, first!.id, "present");
  await t.markClass(db, user, third!.id, "medical");
  const slot = first!.slotId!;
  const wednesday = { ...monday9, weekday: 3, fromDate: "2030-01-15" };
  await t.updateSlot(db, user, slot, wednesday, "2030-01-15");
  expect(await dates()).toEqual([
    "2030-01-07",
    "2030-01-14",
    "2030-01-16",
    "2030-01-21", // Marked, so it stays.
    "2030-01-23",
    "2030-01-30",
  ]);
  expect((await load()).allClasses[1]!.id).toBe(second!.id);
  await t.deleteSlot(db, user, slot, "2030-01-20");
  expect(await dates()).toEqual(["2030-01-07", "2030-01-14", "2030-01-16", "2030-01-21"]);
});

test("new term dates lay classes out again, and an open-ended term keeps growing", async () => {
  const course = (await t.addCourse(db, user, term.id, "History"))!;
  await t.addSlot(db, user, course, monday9, TODAY);
  await updateTerm(db, user, term.id, { ...termInput, endDate: "2030-01-20" });
  await t.layOutTerm(db, user, term.id, TODAY);
  expect(await dates()).toEqual(["2030-01-07", "2030-01-14"]);
  await updateTerm(db, user, term.id, { ...termInput, endDate: null });
  await t.layOutTerm(db, user, term.id, TODAY);
  term = (await getTerm(db, user, term.id))!;
  expect((await dates()).at(-1)).toBe("2030-04-01");
  await load("2030-03-20");
  expect((await dates()).at(-1)).toBe("2030-06-10");
  expect(new Set(await dates()).size).toBe((await dates()).length);
});

test("cancelled and holiday classes leave the total, moved count once, extras add", async () => {
  const course = (await t.addCourse(db, user, term.id, "History"))!;
  await t.addSlot(db, user, course, monday9, TODAY);
  const [one, two, three] = (await load()).allClasses;
  await t.setCancelled(db, user, one!.id, true);
  await t.addBreak(db, user, term.id, {
    name: "Festival",
    startDate: "2030-01-20",
    endDate: "2030-01-22",
  });
  const to = { date: "2030-01-15", startTime: "11:00", endTime: "12:00", room: null };
  await t.moveClass(db, user, two!.id, to);
  await t.moveClass(db, user, two!.id, { ...to, date: "2030-01-21" });
  await t.addExtraClass(db, user, course, { ...to, date: "2030-01-22" });
  await t.bulkMark(db, user, term.id, {
    startDate: "2030-01-01",
    endDate: "2030-02-03",
    courseId: "",
    mark: "present",
    replace: false,
  });
  const loaded = await load("2030-02-03", "23:00");
  // The moved class, the extra and the last Monday. Moved and extra ones count in a holiday.
  expect(loaded.summaryOf(loaded.courses[0]!)).toMatchObject({ counted: 3, attended: 3 });
  const byId = new Map(loaded.allClasses.map((c) => [c.id, c]));
  expect(byId.get(two!.id)).toMatchObject({ movedFrom: "2030-01-14", mark: "present" });
  expect(byId.get(three!.id)!.mark).toBeNull();
  // Laying out again must not bring back the moved or cancelled class.
  await t.layOutTerm(db, user, term.id, TODAY);
  expect((await load()).allClasses).toHaveLength(5);
});

test("bulk marks keep existing ones unless asked, and undo restores exactly", async () => {
  const course = (await t.addCourse(db, user, term.id, "History"))!;
  await t.addSlot(db, user, course, monday9, TODAY);
  const range = { startDate: "2030-01-07", endDate: "2030-01-21", courseId: "" };
  const marks = async () => (await load()).allClasses.map((c) => c.mark);
  const [one, two] = (await load()).allClasses;
  await t.markClass(db, user, one!.id, "late");
  expect(await t.bulkMark(db, user, term.id, { ...range, mark: "absent", replace: false })).toBe(2);
  expect(await marks()).toEqual(["late", "absent", "absent", null]);
  expect(await t.bulkMark(db, user, term.id, { ...range, mark: "medical", replace: true })).toBe(3);
  const undo = (await t.latestUndo(db, user))!;
  expect(undo.label).toBe("Marked 3 classes medical leave.");
  await t.markClass(db, user, two!.id, "present");
  await t.undoMarks(db, user, undo.id);
  // The second was marked again since, so undo leaves it alone.
  expect(await marks()).toEqual(["late", "present", "absent", null]);
});

test("classes become pending once they start, not before", async () => {
  const course = (await t.addCourse(db, user, term.id, "History"))!;
  await t.addSlot(db, user, course, monday9, TODAY);
  expect((await load(TODAY, "08:59")).pending).toHaveLength(0);
  expect((await load(TODAY, "09:00")).pending).toHaveLength(1);
  expect((await load("2030-01-20", "00:00")).pending).toHaveLength(2);
});

test("joining mid-term skips earlier classes and uses the counts entered", async () => {
  const course = (await t.addCourse(db, user, term.id, "History"))!;
  await t.addSlot(db, user, course, monday9, TODAY);
  const { data } = courseInput({ trackFrom: "2030-01-21", heldBefore: "2", attendedBefore: "1" });
  expect(await t.updateCourse(db, user, course, data!, "2030-01-21")).toBeNull();
  const loaded = await load("2030-01-21", "08:00");
  expect(loaded.allClasses.map((c) => c.date)).toEqual(["2030-01-21", "2030-01-28"]);
  expect(loaded.summaryOf(loaded.courses[0]!)).toMatchObject({ percent: 50, absences: 1 });
  expect(courseInput({ heldBefore: "2", attendedBefore: "3", trackFrom: TODAY }).state).toBeTruthy();
  expect(courseInput({ heldBefore: "2" }).state?.fields?.trackFrom).toBeTruthy();
  expect(courseInput({ absenceLimit: "own" }).state?.fields?.maxAbsences).toBeTruthy();
});

test("combined courses share rules, can't chain, and split if the main one is hidden", async () => {
  const [a, b, c] = await Promise.all(
    ["A", "B", "C"].map(async (n) => (await t.addCourse(db, user, term.id, n))!),
  );
  const combine = (id: string, name: string, other: string) =>
    t.updateCourse(db, user, id, courseInput({ name, combinedWithId: other }).data as CourseInput, TODAY);
  expect(await combine(b!, "B", a!)).toBeNull();
  expect(await combine(c!, "C", b!)).toMatch(/already combined/);
  expect(await combine(a!, "A", c!)).toMatch(/Separate them first/);
  expect(await combine(c!, "C", c!)).toMatch(/another course/);
  await t.updateCourse(db, user, a!, courseInput({ name: "A", minPercent: "90" }).data!, TODAY);
  let loaded = await load();
  const find = (name: string) => loaded.courses.find((x) => x.name === name)!;
  expect(loaded.limitsOf(find("B")).minPercent).toBe(90);
  await t.setCourseHidden(db, user, a!, true);
  loaded = await load();
  expect(loaded.active.map((x) => x.name)).toEqual(["B", "C"]);
  expect(loaded.limitsOf(find("B")).minPercent).toBe(75);
});

test("another student can't add to, change or mark this timetable", async () => {
  await setOpenSignup(db, true);
  const joined = await signUp(
    db,
    { email: "o@example.com", name: "O", password: "long-password", timezone: "UTC" },
    undefined,
  );
  const other = joined.ok ? joined.value : "";
  const course = (await t.addCourse(db, user, term.id, "History"))!;
  await t.addSlot(db, user, course, monday9, TODAY);
  const before = (await load()).allClasses;
  const id = before[0]!.id;
  const one = { date: TODAY, startTime: "11:00", endTime: "12:00", room: null };
  expect(await t.addCourse(db, other, term.id, "X")).toBeNull();
  expect(await t.addSlot(db, other, course, monday9, TODAY)).toBe(false);
  expect(await t.updateSlot(db, other, before[0]!.slotId!, monday9, TODAY)).toBe(false);
  expect(await t.addExtraClass(db, other, course, one)).toBe(false);
  expect(await t.moveClass(db, other, id, one)).toBe(false);
  expect(await t.addBreak(db, other, term.id, { name: "x", startDate: TODAY, endDate: TODAY })).toBe(false);
  expect(await t.updateCourse(db, other, course, courseInput().data!, TODAY)).toBeTruthy();
  await t.markClass(db, other, id, "absent");
  await t.setCancelled(db, other, id, true);
  await t.deleteSlot(db, other, before[0]!.slotId!, TODAY);
  await t.setCourseHidden(db, other, course, true);
  await t.deleteCourse(db, other, course);
  await t.layOutTerm(db, other, term.id, TODAY);
  const range = { startDate: TODAY, endDate: "2030-02-01", courseId: "" };
  await t.bulkMark(db, other, term.id, { ...range, mark: "absent", replace: true });
  expect((await load()).allClasses).toEqual(before);
  await t.markClass(db, user, id, "present");
  await t.undoMarks(db, other, (await t.latestUndo(db, user))!.id);
  expect((await load()).allClasses[0]!.mark).toBe("present");
});

test("the term shown is today's, then the next one, then the last", () => {
  const make = (id: string, startDate: string, endDate: string) =>
    ({ id, startDate, endDate, archivedAt: null }) as Term;
  const all = [make("a", "2030-01-01", "2030-03-01"), make("b", "2030-04-01", "2030-06-01")];
  expect(chooseTerm(all, "2030-02-01")?.id).toBe("a");
  expect(chooseTerm(all, "2030-03-15")?.id).toBe("b");
  expect(chooseTerm(all, "2030-07-01")?.id).toBe("b");
  expect(chooseTerm(all, "2030-02-01", "b")?.id).toBe("b");
  expect(chooseTerm([], "2030-02-01")).toBeNull();
});
