import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, PageTitle } from "@/components/ui";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { formatDate, todayIn } from "@/lib/dates";
import { currentTerm, listTerms } from "@/lib/terms";

export default async function TodayPage() {
  const user = await requireUser();
  const all = await listTerms(db(), user.id);
  if (all.length === 0 && !user.termWord) redirect("/onboarding");
  const today = todayIn(user.timezone);
  const term = currentTerm(all, today);

  return (
    <>
      <PageTitle note={formatDate(today)}>Today</PageTitle>
      {term ? (
        <Card title={term.name}>
          <dl className="grid gap-3 sm:grid-cols-3">
            <Fact label="Minimum attendance" value={`${term.minPercent}%`} />
            <Fact label="Maximum absences" value={term.maxAbsences?.toString() ?? "No limit"} />
            <Fact label="Last day" value={term.endDate ? formatDate(term.endDate) : "Not set"} />
          </dl>
          <Link href={`/terms/${term.id}`} className="font-medium text-brand underline">
            Change these rules
          </Link>
        </Card>
      ) : (
        <Card title="No term is running today">
          <p>Add a term, or check the dates on the ones you have.</p>
          <Link href="/terms" className="font-medium text-brand underline">
            Go to terms
          </Link>
        </Card>
      )}
      <p className="text-soft">Classes, meals and laundry aren&apos;t built yet.</p>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-soft">{label}</dt>
      <dd className="text-xl font-semibold">{value}</dd>
    </div>
  );
}
