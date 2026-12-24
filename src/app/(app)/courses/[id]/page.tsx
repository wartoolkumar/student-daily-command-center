import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AttendanceDetail } from "@/components/attendance";
import { ActionForm, Field, SelectField, Submit } from "@/components/form";
import { ButtonLink, Card, PageTitle } from "@/components/ui";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { formatDate, WEEKDAYS } from "@/lib/dates";
import { loadPage } from "@/lib/page";
import { breakFor, getCourse, listSlots, MARK_NAMES } from "@/lib/timetable";
import { deleteCourseAction, hideCourseAction, updateCourseAction } from "../../actions";

export const metadata: Metadata = { title: "Course" };

export default async function CoursePage({ params }: PageProps<"/courses/[id]">) {
  const user = await requireUser();
  const course = await getCourse(db(), user.id, (await params).id);
  if (!course) notFound();
  const { now, loaded } = await loadPage(course.termId);
  if (!loaded) notFound();
  const { term } = loaded;
  const summary = course.hiddenAt ? null : loaded.summaryOf(course);
  const group = loaded.groupOf(course);
  const main = loaded.courses.find((c) => c.id === group)!;
  const partners = loaded.active.filter((c) => c.id !== course.id && loaded.groupOf(c) === group);
  const slots = (await listSlots(db(), user.id, term.id)).filter(
    ({ slot }) => slot.courseId === course.id,
  );
  const past = loaded.allClasses
    .filter((c) => c.courseId === course.id && c.date <= now.date)
    .reverse();

  return (
    <>
      <PageTitle note={term.name}>{course.name}</PageTitle>
      {summary && (
        <Card>
          {partners.length > 0 && (
            <p className="text-sm text-soft">
              Shared with {partners.map((c) => c.name).join(" and ")}
            </p>
          )}
          <AttendanceDetail summary={summary} limits={loaded.limitsOf(course)} />
        </Card>
      )}

      <Card title="Weekly classes">
        {slots.length > 0 ? (
          <ul className="grid gap-2">
            {slots.map(({ slot }) => (
              <li key={slot.id}>
                <Link href={`/timetable/${slot.id}`} className="text-brand underline">
                  {WEEKDAYS[slot.weekday - 1]}, {slot.startTime} to {slot.endTime}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>None yet.</p>
        )}
        {!course.hiddenAt && (
          <ButtonLink href={`/timetable/new?term=${term.id}&course=${course.id}`}>
            Add a class
          </ButtonLink>
        )}
      </Card>

      <Card title="Rules">
        {group !== course.id && (
          <p className="text-sm text-soft">
            This course uses the minimum and absence limit of {main.name}.
          </p>
        )}
        <ActionForm action={updateCourseAction}>
          <input type="hidden" name="id" value={course.id} />
          <Field name="name" label="Name" defaultValue={course.name} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              name="minPercent"
              label="Minimum attendance (%)"
              inputMode="decimal"
              defaultValue={course.minPercent ?? ""}
              hint={`Leave blank to use the term's ${term.minPercent}%.`}
            />
            <Field
              name="weight"
              label="Weight of each class"
              inputMode="decimal"
              defaultValue={course.weight}
              hint="Affects the percentage only. A missed class is always one absence."
            />
            <SelectField
              name="absenceLimit"
              label="Maximum absences"
              defaultValue={course.absenceLimit}
            >
              <option value="term">
                {term.maxAbsences === null
                  ? "Same as the term (no limit)"
                  : `Same as the term (${term.maxAbsences})`}
              </option>
              <option value="own">This course has its own</option>
              <option value="none">No limit</option>
            </SelectField>
            <Field
              name="maxAbsences"
              label="Its own limit"
              inputMode="numeric"
              defaultValue={course.maxAbsences ?? ""}
              hint="Only used if this course has its own."
            />
            <SelectField
              name="combinedWithId"
              label="Combine with"
              defaultValue={course.combinedWithId ?? ""}
              hint="Shares one percentage, such as a lecture and its lab."
            >
              <option value="">Nothing, keep separate</option>
              {loaded.courses
                .filter((c) => c.id !== course.id && !c.combinedWithId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </SelectField>
            <Field
              name="plannedTotal"
              label="Total classes this term (optional)"
              inputMode="numeric"
              defaultValue={course.plannedTotal ?? ""}
              hint="Overrides the number in your timetable."
            />
          </div>
          <details
            className="rounded-lg border border-line p-4"
            open={course.heldBefore > 0 || Boolean(course.trackFrom)}
          >
            <summary className="cursor-pointer font-medium">Started tracking mid-term?</summary>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Field
                name="trackFrom"
                label="Track in the app from"
                type="date"
                defaultValue={course.trackFrom ?? ""}
                hint="Earlier unmarked classes are removed. Enter their totals here instead."
              />
              <Field
                name="heldBefore"
                label="Classes held before then"
                inputMode="numeric"
                defaultValue={course.heldBefore || ""}
              />
              <Field
                name="attendedBefore"
                label="Attended, including late"
                inputMode="numeric"
                defaultValue={course.attendedBefore || ""}
              />
              <Field
                name="latesBefore"
                label="Of those, late (optional)"
                inputMode="numeric"
                defaultValue={course.latesBefore || ""}
              />
              <Field
                name="medicalBefore"
                label="Medical leave (optional)"
                inputMode="numeric"
                defaultValue={course.medicalBefore || ""}
              />
              <Field
                name="onDutyBefore"
                label="On-duty leave (optional)"
                inputMode="numeric"
                defaultValue={course.onDutyBefore || ""}
              />
            </div>
          </details>
          <Submit>Save course</Submit>
        </ActionForm>
      </Card>

      {past.length > 0 && (
        <details className="rounded-2xl border border-line bg-card p-5 sm:p-6">
          <summary className="cursor-pointer font-medium">Past classes ({past.length})</summary>
          <ul className="mt-3 divide-y divide-line">
            {past.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/classes/${row.id}`}
                  className="flex justify-between gap-4 py-2.5 tabular-nums"
                >
                  <span className="text-brand underline">
                    {formatDate(row.date)}, {row.startTime}
                  </span>
                  <span>
                    {row.cancelled
                      ? "cancelled"
                      : (breakFor(row, loaded.breaks)?.name ??
                        (row.mark ? MARK_NAMES[row.mark] : "not marked"))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Card title={course.hiddenAt ? "Restore this course" : "Not taking this course?"}>
        <p>
          {course.hiddenAt
            ? "It will appear on Today and count again."
            : "Hide it from Today and from every count. You can restore it later with its marks."}
        </p>
        <form action={hideCourseAction}>
          <input type="hidden" name="id" value={course.id} />
          <input type="hidden" name="on" value={course.hiddenAt ? "0" : "1"} />
          <Submit look="plain">{course.hiddenAt ? "Restore course" : "Hide course"}</Submit>
        </form>
        <details>
          <summary className="cursor-pointer text-soft">Delete it for good instead</summary>
          <form action={deleteCourseAction} className="mt-4 grid gap-4">
            <input type="hidden" name="id" value={course.id} />
            <p>This removes the course, its classes and all their marks. It can&apos;t be undone.</p>
            <Submit look="danger">Delete course</Submit>
          </form>
        </details>
      </Card>
    </>
  );
}
