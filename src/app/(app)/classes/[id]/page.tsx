import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UndoBar } from "@/components/classes";
import { ActionForm, Field, Submit } from "@/components/form";
import { MarkButtons } from "@/components/marks";
import { TimeFields } from "@/components/slot-fields";
import { Card, PageTitle, TextLink } from "@/components/ui";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { formatDate, formatDay } from "@/lib/dates";
import { getClass, latestUndo } from "@/lib/timetable";
import { cancelClassAction, deleteExtraAction, moveClassAction } from "../../actions";

export const metadata: Metadata = { title: "Change one class" };

export default async function ClassPage({ params }: PageProps<"/classes/[id]">) {
  const user = await requireUser();
  const found = await getClass(db(), user.id, (await params).id);
  if (!found) notFound();
  const { row, course } = found;
  return (
    <>
      <PageTitle note={`${formatDay(row.date)}, ${row.startTime} to ${row.endTime}`}>
        {course.name}
      </PageTitle>
      <TextLink href={`/day/${row.date}`}>See this day</TextLink>
      <UndoBar undo={await latestUndo(db(), user.id)} />
      {!row.cancelled && (
        <Card title="Attendance">
          <MarkButtons classId={row.id} mark={row.mark} name={course.name} />
        </Card>
      )}
      <Card title={row.cancelled ? "This class is cancelled" : "Cancelled?"}>
        <p>
          {row.cancelled
            ? "It doesn't count towards your attendance."
            : "A cancelled class leaves the total. This changes only this date."}
        </p>
        <form action={cancelClassAction}>
          <input type="hidden" name="id" value={row.id} />
          <input type="hidden" name="on" value={row.cancelled ? "0" : "1"} />
          <Submit look="plain">{row.cancelled ? "It's on after all" : "Mark as cancelled"}</Submit>
        </form>
      </Card>
      <Card title="Moved?">
        <p>
          {row.movedFrom
            ? `First planned for ${formatDate(row.movedFrom)}. It counts once, on its current date.`
            : "A moved class counts once, on its new date."}
        </p>
        <ActionForm action={moveClassAction}>
          <input type="hidden" name="id" value={row.id} />
          <Field name="date" label="New date" type="date" defaultValue={row.date} />
          <TimeFields startTime={row.startTime} endTime={row.endTime} room={row.room} />
          <Submit look="plain">Move class</Submit>
        </ActionForm>
      </Card>
      {!row.slotDate && (
        <form action={deleteExtraAction}>
          <input type="hidden" name="id" value={row.id} />
          <Submit look="danger">Delete this extra class</Submit>
        </form>
      )}
    </>
  );
}
