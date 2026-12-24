import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/form";
import { CourseField, SlotFields } from "@/components/slot-fields";
import { Card, NoTerm, PageTitle } from "@/components/ui";
import { loadPage } from "@/lib/page";
import { addSlotAction } from "../../actions";

export const metadata: Metadata = { title: "Add a class" };

export default async function NewSlotPage({ searchParams }: PageProps<"/timetable/new">) {
  const { term, course } = await searchParams;
  const { loaded } = await loadPage(term);
  if (!loaded) return <NoTerm />;
  return (
    <>
      <PageTitle note={loaded.term.name}>Add a weekly class</PageTitle>
      <Card>
        <ActionForm action={addSlotAction}>
          <input type="hidden" name="termId" value={loaded.term.id} />
          <CourseField
            courses={loaded.active.map(({ id, name }) => ({ id, name }))}
            chosen={typeof course === "string" ? course : undefined}
            canAdd
          />
          <SlotFields fromDate={loaded.term.startDate} />
          <Submit>Add class</Submit>
        </ActionForm>
      </Card>
    </>
  );
}
