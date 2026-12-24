import type { Metadata } from "next";
import { ClassCard, UndoBar } from "@/components/classes";
import { ActionForm, Field, SelectField, Submit } from "@/components/form";
import { Card, NoTerm, PageTitle } from "@/components/ui";
import { db } from "@/db";
import { loadPage } from "@/lib/page";
import { latestUndo } from "@/lib/timetable";
import { bulkMarkAction } from "../actions";

export const metadata: Metadata = { title: "Mark several classes" };
const SHOWN = 20;

export default async function MarkPage() {
  const { user, now, loaded } = await loadPage();
  if (!loaded) return <NoTerm />;
  const { pending } = loaded;
  return (
    <>
      <PageTitle note="Mark a whole day, or a stretch of leave.">Mark several classes</PageTitle>
      <UndoBar undo={await latestUndo(db(), user.id)} />
      <Card>
        <ActionForm action={bulkMarkAction}>
          <input type="hidden" name="termId" value={loaded.term.id} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              name="startDate"
              label="From"
              type="date"
              defaultValue={pending[0]?.date ?? now.date}
            />
            <Field name="endDate" label="To" type="date" defaultValue={now.date} />
            <SelectField name="courseId" label="Course" defaultValue="">
              <option value="">All courses</option>
              {loaded.active.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                </option>
              ))}
            </SelectField>
            <SelectField name="mark" label="Mark as" defaultValue="present">
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
              <option value="medical">Medical leave</option>
              <option value="on_duty">On-duty leave</option>
              <option value="clear">Not marked</option>
            </SelectField>
          </div>
          <label className="flex items-center gap-3">
            <input type="checkbox" name="replace" className="size-5 accent-brand" />
            Replace marks I&apos;ve already made
          </label>
          <Submit>Mark classes</Submit>
        </ActionForm>
      </Card>
      {pending.length > 0 && (
        <section className="grid gap-4">
          <h2 className="text-lg font-semibold">Not marked yet ({pending.length})</h2>
          <ul className="grid gap-4">
            {pending.slice(0, SHOWN).map((row) => (
              <ClassCard key={row.id} row={row} loaded={loaded} showDate />
            ))}
          </ul>
          {pending.length > SHOWN && <p>Showing the oldest {SHOWN}. Mark these to see the rest.</p>}
        </section>
      )}
    </>
  );
}
