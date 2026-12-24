"use client";

import { startTransition, useOptimistic } from "react";
import { markAction } from "@/app/(app)/actions";
import type { Mark } from "@/db/schema";

const main: [Mark, string][] = [
  ["present", "Present"],
  ["absent", "Absent"],
];
const more: [Mark, string][] = [
  ["late", "Late"],
  ["medical", "Medical leave"],
  ["on_duty", "On-duty leave"],
];

/** One tap marks a class. Tapping the same mark again clears it. */
export function MarkButtons({
  classId,
  mark,
  name,
}: {
  classId: string;
  mark: Mark | null;
  name: string;
}) {
  const [shown, show] = useOptimistic(mark);
  const set = (next: Mark) =>
    startTransition(async () => {
      const value = next === shown ? null : next;
      show(value);
      await markAction(classId, value);
    });

  const button = ([value, label]: [Mark, string]) => (
    <button
      key={value}
      type="button"
      aria-pressed={shown === value}
      onClick={() => set(value)}
      className="rounded-lg border border-control px-4 py-2.5 font-medium aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-on-brand"
    >
      {label}
    </button>
  );
  const usesMore = more.some(([value]) => value === shown);

  return (
    <div role="group" aria-label={`Attendance for ${name}`} className="grid gap-2">
      <div className="grid grid-cols-2 gap-2">{main.map(button)}</div>
      <details open={usesMore || undefined}>
        <summary className="w-fit cursor-pointer py-1 text-sm text-soft">Late or leave</summary>
        <div className="mt-1 flex flex-wrap gap-2">{more.map(button)}</div>
      </details>
    </div>
  );
}
