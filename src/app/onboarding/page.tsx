import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { StructureFields, TermFields } from "@/components/term-fields";
import { Card, PageTitle } from "@/components/ui";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { listTerms } from "@/lib/terms";
import { onboardingAction } from "../(app)/actions";

export const metadata: Metadata = { title: "Set up your term" };

export default async function OnboardingPage() {
  const user = await requireUser();
  if ((await listTerms(db(), user.id)).length > 0) redirect("/");
  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 py-10">
      <PageTitle note="You can change all of this later.">Set up your term</PageTitle>
      <Card>
        <ActionForm action={onboardingAction}>
          <StructureFields termWord={user.termWord} termsPerYear={user.termsPerYear} />
          <TermFields />
          <Submit>Save and continue</Submit>
        </ActionForm>
      </Card>
    </main>
  );
}
