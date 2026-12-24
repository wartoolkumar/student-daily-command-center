import type { Mark, Term } from "@/db/schema";

/**
 * The attendance rules, with no database or page code. The blueprint's worked
 * example and edge cases are tests in tests/unit/attendance.test.ts.
 */

export type LeaveRules = Pick<
  Term,
  "medicalRule" | "onDutyRule" | "medicalCap" | "onDutyCap" | "latesPerAbsence"
>;

export type CourseInput = {
  id: string;
  /** Courses with the same group share one percentage, threshold and limit. */
  group: string;
  weight: number;
  plannedTotal: number | null;
  before: { held: number; attended: number; medical: number; onDuty: number; lates: number };
  /** Every class that counts: not cancelled, and not in a holiday or exam week. */
  classes: ClassInput[];
};

export type ClassInput = {
  /** Sorts in time order, such as "2030-01-07 09:00". */
  at: string;
  /** Whether it has started, or was marked on the day. */
  due: boolean;
  mark: Mark | null;
};

export type Limits = { minPercent: number; maxAbsences: number | null };
export type Status = "not-started" | "safe" | "at-risk" | "below" | "cannot-recover";

export type Summary = {
  status: Status;
  /** Null until something counts. */
  percent: number | null;
  attended: number;
  counted: number;
  absences: number;
  pending: number;
  /** Upcoming classes in a row that can be missed now. Null means no limit. */
  safeToday: number | null;
  /** Null when the end of term isn't known. */
  leftThisTerm: number | null;
  /** The rule that stops the student from missing more. */
  limitedBy: "percent" | "absences" | null;
  /** Classes in a row to attend, when below and still able to recover. */
  toRecover: number | null;
};

type Outcome = "attended" | "absent" | "excluded";
type Tally = { attended: number; counted: number; absences: number };

const FAR = 1000;

/** Works out what each past class counts as, applying caps across the whole term. */
function outcomes(courses: CourseInput[], rules: LeaveRules) {
  const used = { medical: 0, onDuty: 0 };
  const cap = { medical: rules.medicalCap, onDuty: rules.onDutyCap };
  const rule = { medical: rules.medicalRule, onDuty: rules.onDutyRule };
  const asOutcome = { present: "attended", absent: "absent", excluded: "excluded" } as const;

  const leave = (kind: "medical" | "onDuty"): Outcome => {
    used[kind] += 1;
    if (cap[kind] !== null && used[kind] > cap[kind]) return "absent";
    return asOutcome[rule[kind]];
  };
  const lates = new Map(courses.map((c) => [c.id, 0]));
  const late = (id: string): Outcome => {
    const n = lates.get(id)! + 1;
    lates.set(id, n);
    return rules.latesPerAbsence && n % rules.latesPerAbsence === 0 ? "absent" : "attended";
  };

  const result = new Map<string, Outcome[]>(courses.map((c) => [c.id, []]));
  // Classes from before the student joined came first, so they use up caps first.
  for (const { id, before } of courses) {
    const list = result.get(id)!;
    const onTime = before.attended - before.lates;
    const missed = before.held - before.attended - before.medical - before.onDuty;
    for (let i = 0; i < onTime; i++) list.push("attended");
    for (let i = 0; i < before.lates; i++) list.push(late(id));
    for (let i = 0; i < before.medical; i++) list.push(leave("medical"));
    for (let i = 0; i < before.onDuty; i++) list.push(leave("onDuty"));
    for (let i = 0; i < missed; i++) list.push("absent");
  }
  const marked = courses
    .flatMap((c) => c.classes.map((k) => ({ ...k, id: c.id })))
    .filter((k) => k.due && k.mark)
    .sort((a, b) => a.at.localeCompare(b.at));
  for (const { id, mark } of marked) {
    const list = result.get(id)!;
    if (mark === "present") list.push("attended");
    else if (mark === "absent") list.push("absent");
    else if (mark === "late") list.push(late(id));
    else list.push(leave(mark === "medical" ? "medical" : "onDuty"));
  }
  return result;
}

const percentMet = (t: Tally, limits: Limits) =>
  t.counted === 0 || t.attended * 100 >= limits.minPercent * t.counted - 1e-9;
const absencesMet = (t: Tally, limits: Limits) =>
  limits.maxAbsences === null || t.absences <= limits.maxAbsences;
const miss = (t: Tally, weight: number): Tally => ({
  attended: t.attended,
  counted: t.counted + weight,
  absences: t.absences + 1,
});
const attend = (t: Tally, weight: number): Tally => ({
  attended: t.attended + weight,
  counted: t.counted + weight,
  absences: t.absences,
});

/**
 * Summarises every group in a term. Pass only the courses the student takes,
 * because hidden ones must not use up leave caps.
 */
export function summarise(
  courses: CourseInput[],
  rules: LeaveRules,
  limitsOf: (group: string) => Limits,
  endKnown: boolean,
): Map<string, Summary> {
  const decided = outcomes(courses, rules);
  const groups = new Map<string, CourseInput[]>();
  for (const course of courses) {
    groups.set(course.group, [...(groups.get(course.group) ?? []), course]);
  }
  return new Map(
    [...groups].map(([id, members]) => [
      id,
      summariseGroup(members, decided, limitsOf(id), endKnown),
    ]),
  );
}

function summariseGroup(
  members: CourseInput[],
  decided: Map<string, Outcome[]>,
  limits: Limits,
  endKnown: boolean,
): Summary {
  let now: Tally = { attended: 0, counted: 0, absences: 0 };
  let worst = now; // Pending classes count as missed here, so skips are never overpromised.
  let pending = 0;
  let known = true;
  const upcoming: { at: string; weight: number }[] = [];

  for (const course of members) {
    for (const outcome of decided.get(course.id)!) {
      if (outcome === "excluded") continue;
      const add = outcome === "attended" ? attend : miss;
      now = add(now, course.weight);
      worst = add(worst, course.weight);
    }
    const unmarked = course.classes.filter((k) => k.due && !k.mark).length;
    pending += unmarked;
    for (let i = 0; i < unmarked; i++) worst = miss(worst, course.weight);

    let ahead = course.classes
      .filter((k) => !k.due)
      .map((k) => ({ at: k.at, weight: course.weight }))
      .sort((a, b) => a.at.localeCompare(b.at));
    if (course.plannedTotal !== null) {
      const held = course.before.held + course.classes.filter((k) => k.due).length;
      const left = Math.max(0, course.plannedTotal - held);
      ahead = Array.from({ length: left }, (_, i) => ahead[i] ?? { at: "~", weight: course.weight });
    } else if (!endKnown) {
      known = false;
    }
    upcoming.push(...ahead);
  }
  upcoming.sort((a, b) => a.at.localeCompare(b.at));

  const usual = members[0]!.weight;
  const next = (i: number) => upcoming[i]?.weight ?? (known ? null : usual);

  // Skipping from now on, one class after another.
  let safeToday: number | null = 0;
  let stoppedBy: Summary["limitedBy"] = null;
  for (let t = worst; ; safeToday++) {
    if (safeToday >= FAR) {
      safeToday = null;
      break;
    }
    if (!percentMet(t, limits) || !absencesMet(t, limits)) {
      stoppedBy = absencesMet(t, limits) ? "percent" : "absences";
      safeToday = Math.max(0, safeToday - 1);
      break;
    }
    const weight = next(safeToday);
    if (weight === null) break;
    t = miss(t, weight);
  }

  // Missing any classes in the rest of the term, and attending all the others.
  let leftThisTerm: number | null = null;
  if (known) {
    // With mixed weights, assume the heaviest are missed, so the number always holds.
    const weights = upcoming.map((u) => u.weight).sort((a, b) => b - a);
    let end = weights.reduce(attend, worst);
    leftThisTerm = 0;
    stoppedBy = null;
    for (const weight of [...weights, null]) {
      if (!percentMet(end, limits) || !absencesMet(end, limits)) {
        stoppedBy = absencesMet(end, limits) ? "percent" : "absences";
        leftThisTerm = Math.max(0, leftThisTerm - 1);
        break;
      }
      if (weight === null) break;
      end = { attended: end.attended - weight, counted: end.counted, absences: end.absences + 1 };
      leftThisTerm++;
    }
  }

  let status: Status;
  let toRecover: number | null = null;
  if (!absencesMet(now, limits)) {
    status = "cannot-recover";
  } else if (!percentMet(now, limits)) {
    status = "cannot-recover";
    for (let t = now, i = 0; i < FAR; i++) {
      const weight = next(i);
      if (weight === null) break;
      t = attend(t, weight);
      if (percentMet(t, limits)) {
        status = "below";
        toRecover = i + 1;
        break;
      }
    }
  } else if (now.counted === 0 && pending === 0) {
    status = "not-started";
  } else {
    const fewest = Math.min(safeToday ?? FAR, leftThisTerm ?? FAR);
    // With no classes left to miss and every rule met, nothing is at risk.
    status = fewest >= 2 || (known && upcoming.length === 0 && pending === 0) ? "safe" : "at-risk";
  }

  return {
    status,
    percent: now.counted ? (now.attended / now.counted) * 100 : null,
    attended: now.attended,
    counted: now.counted,
    absences: now.absences,
    pending,
    safeToday,
    leftThisTerm,
    limitedBy: stoppedBy,
    toRecover,
  };
}

/** One decimal. A percentage below the minimum is never rounded up to look like it meets it. */
export function showPercent(percent: number, minimum = 0): string {
  let shown = Math.round(percent * 10) / 10;
  if (percent < minimum - 1e-9 && shown >= minimum) shown = Math.floor(percent * 10) / 10;
  return `${shown.toFixed(1).replace(/\.0$/, "")}%`;
}
