import { showPercent, type Limits, type Status, type Summary } from "@/lib/attendance";

const looks: Record<Status, { label: string; className: string }> = {
  "not-started": { label: "Not started", className: "text-soft" },
  safe: { label: "Safe", className: "text-brand" },
  "at-risk": { label: "At risk", className: "text-warn" },
  below: { label: "Below", className: "text-danger" },
  "cannot-recover": { label: "Can't recover", className: "text-danger" },
};

export function StatusLabel({ status }: { status: Status }) {
  const { label, className } = looks[status];
  return <span className={`font-semibold ${className}`}>{label}</span>;
}

const classesCount = (n: number) => (n === 1 ? "1 class" : `${n} classes`);

/** One sentence that says what the student can do next. */
export function advice(s: Summary, limits: Limits): string {
  if (s.status === "not-started") return "Nothing has counted yet.";
  if (s.status === "cannot-recover") {
    return limits.maxAbsences !== null && s.absences > limits.maxAbsences
      ? `You've missed ${s.absences}, and the limit is ${limits.maxAbsences}.`
      : `There aren't enough classes left to reach ${limits.minPercent}%.`;
  }
  if (s.status === "below") {
    return `Attend the next ${classesCount(s.toRecover!)} in a row to reach ${limits.minPercent}%.`;
  }
  if (s.safeToday === null) return "You can miss any number of classes.";
  const now = s.safeToday === 0 ? "Don't miss the next one" : `${s.safeToday} safe to miss now`;
  return s.leftThisTerm === null ? `${now}.` : `${now}, ${s.leftThisTerm} left this term.`;
}

export function AttendanceLine({ summary, limits }: { summary: Summary; limits: Limits }) {
  return (
    <p className="text-sm">
      <StatusLabel status={summary.status} />
      {summary.percent !== null && (
        <span className="tabular-nums"> {showPercent(summary.percent, limits.minPercent)}</span>
      )}
      <span className="text-soft"> · {advice(summary, limits)}</span>
    </p>
  );
}

export function AttendanceDetail({ summary, limits }: { summary: Summary; limits: Limits }) {
  const limitedBy = {
    percent: `the ${limits.minPercent}% minimum`,
    absences: `the limit of ${limits.maxAbsences} absences`,
  };
  const facts = [
    ["Attendance", summary.percent === null ? "None yet" : showPercent(summary.percent, limits.minPercent)],
    ["Safe today", summary.safeToday ?? "No limit"],
    ["Left this term", summary.leftThisTerm ?? "Unknown"],
    [
      "Absences",
      limits.maxAbsences === null ? summary.absences : `${summary.absences} of ${limits.maxAbsences}`,
    ],
  ] as const;
  return (
    <div className="grid gap-4">
      <AttendanceLine summary={summary} limits={limits} />
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-soft">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-1 text-sm text-soft">
        {summary.limitedBy && (summary.status === "safe" || summary.status === "at-risk") && (
          <p>Skips are limited by {limitedBy[summary.limitedBy]}.</p>
        )}
        {summary.pending > 0 && (
          <p>
            {classesCount(summary.pending)} not marked. Skips treat{" "}
            {summary.pending === 1 ? "it" : "them"} as missed until you mark{" "}
            {summary.pending === 1 ? "it" : "them"}.
          </p>
        )}
        {summary.leftThisTerm === null && (
          <p>Add the last day of term, or this course&apos;s total, to see skips left this term.</p>
        )}
      </div>
    </div>
  );
}
