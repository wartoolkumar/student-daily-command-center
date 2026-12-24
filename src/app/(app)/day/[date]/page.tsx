import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClassCard, UndoBar } from "@/components/classes";
import { ActionForm, Field, Submit } from "@/components/form";
import { CourseField, TimeFields } from "@/components/slot-fields";
import { Card, NoTerm, PageTitle, TextLink } from "@/components/ui";
import { db } from "@/db";
import { addDays, formatDay } from "@/lib/dates";
import { loadPage } from "@/lib/page";
import { latestUndo } from "@/lib/timetable";
import { addExtraAction } from "../../actions";

export const metadata: Metadata = { title: "Day" };

export default async function DayPage({ params }: PageProps<"/day/[date]">) {
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) notFound();
  const { user, now, loaded } = await loadPage();
  if (!loaded) return <NoTerm />;
  const rows = loaded.classes.filter((c) => c.date === date);
  return (
    <>
      <PageTitle note={date === now.date ? "Today" : undefined}>{formatDay(date)}</PageTitle>
      <nav aria-label="Days" className="flex gap-x-5">
        <TextLink href={`/day/${addDays(date, -1)}`}>Day before</TextLink>
        <TextLink href={`/day/${addDays(date, 1)}`}>Day after</TextLink>
      </nav>
      <UndoBar undo={await latestUndo(db(), user.id)} />
      {rows.length ? (
        <ul className="grid gap-4">
          {rows.map((row) => (
            <ClassCard key={row.id} row={row} loaded={loaded} />
          ))}
        </ul>
      ) : (
        <p>No classes on this day.</p>
      )}
      {loaded.active.length > 0 && (
        <details className="rounded-2xl border border-line bg-card p-5 sm:p-6">
          <summary className="cursor-pointer font-medium">Add an extra class</summary>
          <div className="mt-5">
            <ActionForm action={addExtraAction}>
              <CourseField courses={loaded.active.map(({ id, name }) => ({ id, name }))} />
              <Field name="date" label="Date" type="date" defaultValue={date} />
              <TimeFields />
              <Submit>Add extra class</Submit>
            </ActionForm>
          </div>
        </details>
      )}
    </>
  );
}
