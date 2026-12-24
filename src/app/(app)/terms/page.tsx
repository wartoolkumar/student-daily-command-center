import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { StructureFields } from "@/components/term-fields";
import { Card, PageTitle } from "@/components/ui";
import { db } from "@/db";
import type { Term } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { listTerms } from "@/lib/terms";
import { structureAction } from "../actions";

export const metadata: Metadata = { title: "Terms" };

export default async function TermsPage() {
  const user = await requireUser();
  const all = await listTerms(db(), user.id);
  const active = all.filter((t) => !t.archivedAt);
  const archived = all.filter((t) => t.archivedAt);
  return (
    <>
      <PageTitle note="Each term keeps its own dates and attendance rules.">Terms</PageTitle>
      <Card title="Active">
        {active.length ? <TermList terms={active} /> : <p>No active terms.</p>}
        <Link
          href="/terms/new"
          className="justify-self-start rounded-lg bg-brand px-5 py-2.5 font-medium text-on-brand"
        >
          Add a term
        </Link>
      </Card>
      {archived.length > 0 && (
        <Card title="Archived">
          <TermList terms={archived} />
        </Card>
      )}
      <Card title="Academic year">
        <ActionForm action={structureAction}>
          <StructureFields termWord={user.termWord} termsPerYear={user.termsPerYear} />
          <Submit look="plain">Save</Submit>
        </ActionForm>
      </Card>
    </>
  );
}

function TermList({ terms }: { terms: Term[] }) {
  return (
    <ul className="divide-y divide-line">
      {terms.map((term) => (
        <li key={term.id}>
          <Link href={`/terms/${term.id}`} className="grid gap-0.5 py-3">
            <span className="font-medium text-brand underline">{term.name}</span>
            <span className="text-sm text-soft">
              {formatDate(term.startDate)}
              {term.endDate ? ` to ${formatDate(term.endDate)}` : " onwards"}, minimum{" "}
              {term.minPercent}%
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
