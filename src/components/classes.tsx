import Link from "next/link";
import { undoAction } from "@/app/(app)/actions";
import type { ClassRow } from "@/db/schema";
import { formatDate } from "@/lib/dates";
import { breakFor, type LoadedTerm } from "@/lib/timetable";
import { AttendanceLine } from "./attendance";
import { MarkButtons } from "./marks";

export function UndoBar({ undo }: { undo: { id: string; label: string } | null }) {
  if (!undo) return null;
  return (
    <form
      action={undoAction}
      role="status"
      className="flex items-center justify-between gap-4 rounded-xl bg-tint px-4 py-2"
    >
      <input type="hidden" name="id" value={undo.id} />
      <span>{undo.label}</span>
      <button type="submit" className="px-2 py-1.5 font-medium text-brand underline">
        Undo
      </button>
    </form>
  );
}

/** One class, with its marks and the course's skip count. */
export function ClassCard({
  row,
  loaded,
  highlight,
  showDate,
}: {
  row: ClassRow;
  loaded: LoadedTerm;
  highlight?: string;
  showDate?: boolean;
}) {
  const course = loaded.courses.find((c) => c.id === row.courseId)!;
  const summary = loaded.summaryOf(course);
  const holiday = breakFor(row, loaded.breaks);
  const off = row.cancelled ? "Cancelled" : holiday?.name;
  return (
    <li
      className={`grid gap-3 rounded-2xl border bg-card p-4 sm:p-5 ${highlight ? "border-brand" : "border-line"}`}
    >
      {highlight && <p className="text-sm font-semibold text-brand">{highlight}</p>}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold break-words">
            <Link href={`/courses/${course.id}`}>{course.name}</Link>
          </h3>
          <p className="text-soft tabular-nums">
            {showDate && `${formatDate(row.date)}, `}
            {row.startTime} to {row.endTime}
            {row.room && `, ${row.room}`}
          </p>
          {row.movedFrom && (
            <p className="text-sm text-soft">Moved from {formatDate(row.movedFrom)}</p>
          )}
          {!row.slotDate && <p className="text-sm text-soft">Extra class</p>}
        </div>
        <Link href={`/classes/${row.id}`} className="shrink-0 text-brand underline">
          Change<span className="sr-only"> {course.name}</span>
        </Link>
      </div>
      {off ? (
        <p className="font-medium">{off}. This class doesn&apos;t count.</p>
      ) : (
        <>
          <MarkButtons classId={row.id} mark={row.mark} name={course.name} />
          {summary && <AttendanceLine summary={summary} limits={loaded.limitsOf(course)} />}
        </>
      )}
    </li>
  );
}
