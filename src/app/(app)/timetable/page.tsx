import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, Submit } from "@/components/form";
import { ButtonLink, Card, NoTerm, PageTitle } from "@/components/ui";
import { db } from "@/db";
import { formatDate, WEEKDAYS } from "@/lib/dates";
import { loadPage } from "@/lib/page";
import { listSlots } from "@/lib/timetable";
import { addBreakAction, deleteBreakAction } from "../actions";

export const metadata: Metadata = { title: "Timetable" };
const weekNames = { every: "", a: "Week A", b: "Week B" };

export default async function TimetablePage({ searchParams }: PageProps<"/timetable">) {
  const { user, loaded } = await loadPage((await searchParams).term);
  if (!loaded) return <NoTerm />;
  const { term } = loaded;
  const slots = (await listSlots(db(), user.id, term.id)).filter((s) => !s.hiddenAt);
  return (
    <>
      <PageTitle note={term.name}>Timetable</PageTitle>
      <ButtonLink href={`/timetable/new?term=${term.id}`}>Add a class</ButtonLink>
      {slots.length === 0 && <p>No weekly classes yet.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {WEEKDAYS.map((day, i) => {
          const rows = slots.filter(({ slot }) => slot.weekday === i + 1);
          return (
            rows.length > 0 && (
              <Card key={day} title={day}>
                <ul className="divide-y divide-line">
                  {rows.map(({ slot, courseName }) => (
                    <li key={slot.id}>
                      <Link href={`/timetable/${slot.id}`} className="grid py-2.5">
                        <span className="font-medium text-brand underline">{courseName}</span>
                        <span className="text-sm text-soft tabular-nums">
                          {[`${slot.startTime} to ${slot.endTime}`, slot.room, weekNames[slot.weeks]]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )
          );
        })}
      </div>
      <Card title="Holidays and exam weeks">
        <p>Timetable classes on these dates don&apos;t count.</p>
        {loaded.breaks.length > 0 && (
          <ul className="divide-y divide-line">
            {loaded.breaks.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="font-medium">{b.name}</span>
                  <span className="block text-sm text-soft">
                    {formatDate(b.startDate)}
                    {b.endDate !== b.startDate && ` to ${formatDate(b.endDate)}`}
                  </span>
                </span>
                <form action={deleteBreakAction}>
                  <input type="hidden" name="id" value={b.id} />
                  <Submit look="plain">Remove</Submit>
                </form>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={addBreakAction}>
          <input type="hidden" name="termId" value={term.id} />
          <Field name="name" label="Name" placeholder="Mid-term exams" />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field name="startDate" label="First day" type="date" />
            <Field name="endDate" label="Last day" type="date" />
          </div>
          <Submit look="plain">Add dates</Submit>
        </ActionForm>
      </Card>
    </>
  );
}
