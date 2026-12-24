import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/form";
import { TermFields } from "@/components/term-fields";
import { Card, PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { createTermAction } from "../../actions";

export const metadata: Metadata = { title: "Add a term" };

export default async function NewTermPage() {
  await requireUser();
  return (
    <>
      <PageTitle>Add a term</PageTitle>
      <Card>
        <ActionForm action={createTermAction}>
          <TermFields />
          <Submit>Add term</Submit>
        </ActionForm>
      </Card>
    </>
  );
}
