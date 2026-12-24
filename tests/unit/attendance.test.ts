import { expect, test } from "vitest";
import type { Mark } from "@/db/schema";
import {
  showPercent,
  summarise,
  type CourseInput,
  type LeaveRules,
  type Limits,
} from "@/lib/attendance";

const rules: LeaveRules = {
  medicalRule: "excluded",
  onDutyRule: "present",
  medicalCap: null,
  onDutyCap: null,
  latesPerAbsence: null,
};
const none = { held: 0, attended: 0, medical: 0, onDuty: 0, lates: 0 };

/** Classes from a list such as { present: 23, absent: 4 }, then `ahead` more to come. */
function course(
  marks: Partial<Record<Mark | "pending", number>>,
  ahead = 0,
  over: Partial<CourseInput> = {},
): CourseInput {
  const past = Object.entries(marks).flatMap(([mark, n]) =>
    Array.from({ length: n }, () => (mark === "pending" ? null : (mark as Mark))),
  );
  const at = (i: number) => String(i).padStart(4, "0");
  return {
    id: "c",
    group: "c",
    weight: 1,
    plannedTotal: null,
    before: none,
    classes: [
      ...past.map((mark, i) => ({ at: at(i), due: true, mark })),
      ...Array.from({ length: ahead }, (_, i) => ({ at: at(past.length + i), due: false, mark: null })),
    ],
    ...over,
  };
}
const one = (c: CourseInput, limits: Limits, r = rules, endKnown = true) =>
  summarise([c], r, () => limits, endKnown).get("c")!;
const at75 = { minPercent: 75, maxAbsences: null };

test("the blueprint's worked example", () => {
  const c = course({ present: 23, on_duty: 1, medical: 2, absent: 4 }, 10);
  const result = one(c, { minPercent: 75, maxAbsences: 7 });
  expect(result).toMatchObject({
    counted: 28,
    attended: 24,
    absences: 4,
    safeToday: 3,
    leftThisTerm: 3,
    limitedBy: "absences",
    status: "safe",
  });
  expect(showPercent(result.percent!)).toBe("85.7%");
  expect(one(c, at75)).toMatchObject({ safeToday: 4, leftThisTerm: 5, limitedBy: "percent" });
});

test("leave beyond the cap counts as absent", () => {
  const c = course({ present: 23, on_duty: 1, medical: 2, absent: 4 }, 10);
  const result = one(c, { minPercent: 75, maxAbsences: 7 }, { ...rules, medicalCap: 1 });
  expect(result).toMatchObject({ counted: 29, attended: 24, absences: 5, safeToday: 2 });
  expect(showPercent(result.percent!)).toBe("82.8%");
});

test("a cap is shared by all courses, in the order leave was taken", () => {
  const a = course({ medical: 2 }, 0, { id: "a", group: "a" });
  const b = course({}, 0, {
    id: "b",
    group: "b",
    classes: [{ at: "0000z", due: true, mark: "medical" }],
  });
  const result = summarise([a, b], { ...rules, medicalCap: 2 }, () => at75, true);
  // Order in time: a, b, a. Only the third goes over.
  expect(result.get("a")!.absences).toBe(1);
  expect(result.get("b")!.absences).toBe(0);
});

test("recovery: 13 of 20 needs 8 in a row, and is lost with only 7 left", () => {
  const marks = { present: 13, absent: 7 };
  expect(one(course(marks, 8), at75)).toMatchObject({ status: "below", toRecover: 8 });
  expect(one(course(marks, 7), at75)).toMatchObject({ status: "cannot-recover", toRecover: null });
});

test("passing the absence limit can't be recovered, whatever the percentage", () => {
  const result = one(course({ present: 90, absent: 4 }, 50), { minPercent: 75, maxAbsences: 3 });
  expect(result).toMatchObject({ status: "cannot-recover", safeToday: 0, leftThisTerm: 0 });
});

test("pending classes leave the percentage alone but count as missed in skips", () => {
  const result = one(course({ present: 9, pending: 2 }, 20), at75);
  expect(result).toMatchObject({ percent: 100, counted: 9, pending: 2, safeToday: 1 });
  expect(result.status).toBe("at-risk");
  expect(one(course({ present: 11 }, 20), at75).safeToday).toBe(3);
});

test("every third late becomes an absence, carrying on from before joining", () => {
  const three = { ...rules, latesPerAbsence: 3 };
  expect(one(course({ late: 3 }, 5), at75, three)).toMatchObject({ attended: 2, absences: 1 });
  const joined = course({ late: 1 }, 5, { before: { ...none, held: 4, attended: 4, lates: 2 } });
  expect(one(joined, at75, three)).toMatchObject({ counted: 5, attended: 4, absences: 1 });
  expect(one(course({ late: 3 }), at75)).toMatchObject({ attended: 3, absences: 0 });
});

test("counts from before joining include leave", () => {
  const c = course({}, 5, {
    before: { held: 10, attended: 6, medical: 2, onDuty: 1, lates: 0 },
  });
  expect(one(c, at75)).toMatchObject({ counted: 8, attended: 7, absences: 1 });
});

test("combined courses share a percentage by weight, but a lab is one absence", () => {
  const lecture = course({ present: 8, absent: 2 }, 0, { id: "l", group: "l" });
  const lab = course({ present: 2, absent: 1 }, 0, { id: "b", group: "l", weight: 2 });
  const result = summarise([lecture, lab], rules, () => at75, true);
  expect(result.size).toBe(1);
  expect(result.get("l")).toMatchObject({ attended: 12, counted: 16, absences: 3, percent: 75 });
});

test("with mixed weights, skips left assume the heavier classes are missed", () => {
  const lecture = course({ present: 4 }, 2, { id: "l", group: "l" });
  const lab = course({ present: 2 }, 1, { id: "b", group: "l", weight: 2 });
  // 12 in total, so 3 may be lost: the lab (2) and one lecture (1).
  expect(summarise([lecture, lab], rules, () => at75, true).get("l")!.leftThisTerm).toBe(2);
});

test("a total from the student overrides the timetable, even without an end date", () => {
  const c = course({ present: 10 }, 3, { plannedTotal: 20 });
  expect(one(c, at75, rules, false).leftThisTerm).toBe(5);
  expect(one(course({ present: 10 }, 30, { plannedTotal: 12 }), at75).leftThisTerm).toBe(2);
});

test("without an end date only the skips from now are known", () => {
  const result = one(course({ present: 9 }, 1), at75, rules, false);
  expect(result).toMatchObject({ safeToday: 3, leftThisTerm: null, limitedBy: "percent" });
});

test("edges: nothing held, nothing required, everything required, term over", () => {
  expect(one(course({}, 10), at75)).toMatchObject({ status: "not-started", percent: null });
  const free = { minPercent: 0, maxAbsences: null };
  expect(one(course({ absent: 3 }, 0), free, rules, false)).toMatchObject({
    status: "safe",
    safeToday: null,
  });
  const all = { minPercent: 100, maxAbsences: null };
  expect(one(course({ present: 5 }, 5), all)).toMatchObject({ status: "at-risk", leftThisTerm: 0 });
  expect(one(course({ present: 5, absent: 1 }, 50), all).status).toBe("cannot-recover");
  expect(one(course({ present: 5 }), at75)).toMatchObject({ status: "safe", leftThisTerm: 0 });
  expect(one(course({ medical: 3 }, 2), at75).percent).toBeNull();
  expect(showPercent(74.96, 75)).toBe("74.9%");
  expect(showPercent(75)).toBe("75%");
});
