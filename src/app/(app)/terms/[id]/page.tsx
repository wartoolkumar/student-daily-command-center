import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { TermFields } from "@/components/term-fields";
import { Card, PageTitle, TextLink } from "@/components/ui";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { getTerm } from "@/lib/terms";
import { archiveTermAction, deleteTermAction, updateTermAction } from "../../actions";

export const metadata: Metadata = { title: "Edit term" };

export default async function TermPage({ params }: PageProps<"/terms/[id]">) {
  const user = await requireUser();
  const term = await getTerm(db(), user.id, (await params).id);
  if (!term) notFound();
  return (
    <>
      <PageTitle>{term.name}</PageTitle>
      <p className="flex flex-wrap gap-x-5 gap-y-2">
        <TextLink href={`/timetable?term=${term.id}`}>Timetable</TextLink>
        <TextLink href={`/courses?term=${term.id}`}>Courses and attendance</TextLink>
      </p>
      <Card>
        <ActionForm action={updateTermAction}>
          <input type="hidden" name="id" value={term.id} />
          <TermFields term={term} />
          <Submit>Save changes</Submit>
        </ActionForm>
      </Card>
      <Card title={term.archivedAt ? "Bring this term back" : "Archive this term"}>
        <p>
          {term.archivedAt
            ? "It will count as active again."
            : "It stays readable, but stops appearing on Today."}
        </p>
        <form action={archiveTermAction}>
          <input type="hidden" name="id" value={term.id} />
          <input type="hidden" name="on" value={term.archivedAt ? "0" : "1"} />
          <Submit look="plain">{term.archivedAt ? "Restore term" : "Archive term"}</Submit>
        </form>
      </Card>
      <details className="rounded-2xl border border-line bg-card p-5 sm:p-6">
        <summary className="cursor-pointer font-medium">Delete this term</summary>
        <form action={deleteTermAction} className="mt-4 grid gap-4">
          <input type="hidden" name="id" value={term.id} />
          <p>This removes the term, its courses and all their marks for good. Archive it instead to keep a record.</p>
          <Submit look="danger">Delete for good</Submit>
        </form>
      </details>
    </>
  );
}
