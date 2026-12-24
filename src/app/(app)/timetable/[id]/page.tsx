import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { SlotFields } from "@/components/slot-fields";
import { Card, PageTitle } from "@/components/ui";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { nowIn } from "@/lib/dates";
import { getCourse, getSlot } from "@/lib/timetable";
import { deleteSlotAction, updateSlotAction } from "../../actions";

export const metadata: Metadata = { title: "Change a class" };

export default async function SlotPage({ params }: PageProps<"/timetable/[id]">) {
  const user = await requireUser();
  const slot = await getSlot(db(), user.id, (await params).id);
  const course = slot && (await getCourse(db(), user.id, slot.courseId));
  if (!course) notFound();
  const today = nowIn(user.timezone).date;
  return (
    <>
      <PageTitle note="Changes the class every week. To change one date, open it from Today.">
        {course.name}
      </PageTitle>
      <Card>
        <ActionForm action={updateSlotAction}>
          <input type="hidden" name="id" value={slot.id} />
          <input type="hidden" name="termId" value={course.termId} />
          <SlotFields slot={slot} fromDate={slot.fromDate > today ? slot.fromDate : today} />
          <Submit>Save changes</Submit>
        </ActionForm>
      </Card>
      <Card title="Remove from the timetable">
        <p>This removes unmarked classes from today on. Earlier ones stay in your record.</p>
        <form action={deleteSlotAction}>
          <input type="hidden" name="id" value={slot.id} />
          <input type="hidden" name="termId" value={course.termId} />
          <Submit look="danger">Remove class</Submit>
        </form>
      </Card>
    </>
  );
}
