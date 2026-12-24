import { redirect } from "next/navigation";
import { ClassCard, UndoBar } from "@/components/classes";
import { ButtonLink, Card, NoTerm, PageTitle, TextLink } from "@/components/ui";
import { db } from "@/db";
import { formatDate, formatDay } from "@/lib/dates";
import { loadPage } from "@/lib/page";
import { breakFor, latestUndo } from "@/lib/timetable";

export default async function TodayPage() {
  const { user, now, terms, loaded } = await loadPage();
  if (terms.length === 0 && !user.termWord) redirect("/onboarding");
  const undo = await latestUndo(db(), user.id);
  const heading = <PageTitle note={formatDay(now.date)}>Today</PageTitle>;
  if (!loaded) {
    return (
      <>
        {heading}
        <NoTerm />
      </>
    );
  }

  const today = loaded.classes.filter((c) => c.date === now.date);
  const on = today.filter((c) => !c.cancelled && !breakFor(c, loaded.breaks));
  const next = on.find((c) => c.endTime > now.time && !c.mark);
  const others = today.filter((c) => c !== next);
  const earlier = loaded.pending.filter((c) => c.date < now.date).length;
  const upcoming = loaded.classes.find(
    (c) => c.date > now.date && !c.cancelled && !breakFor(c, loaded.breaks),
  );
  const holiday = loaded.breaks.find((b) => b.startDate <= now.date && now.date <= b.endDate);

  return (
    <>
      {heading}
      <UndoBar undo={undo} />
      {earlier > 0 && (
        <p>
          <TextLink href="/mark">
            {earlier === 1 ? "1 earlier class isn't marked" : `${earlier} earlier classes aren't marked`}
          </TextLink>
        </p>
      )}
      {loaded.courses.length === 0 ? (
        <Card title="Add your timetable">
          <p>Add each weekly class once, and it appears here on the right days.</p>
          <ButtonLink href="/timetable/new">Add a class</ButtonLink>
        </Card>
      ) : today.length === 0 ? (
        <Card title={holiday ? holiday.name : "No classes today"}>
          <p>
            {upcoming
              ? `Your next class is on ${formatDay(upcoming.date)} at ${upcoming.startTime}.`
              : now.date < loaded.term.startDate
                ? `${loaded.term.name} starts on ${formatDate(loaded.term.startDate)}.`
                : "There are no more classes in your timetable."}
          </p>
          {upcoming && <TextLink href={`/day/${upcoming.date}`}>See that day</TextLink>}
        </Card>
      ) : (
        <ul className="grid gap-4">
          {next && (
            <ClassCard
              row={next}
              loaded={loaded}
              highlight={next.startTime <= now.time ? "Now" : "Next class"}
            />
          )}
          {others.map((row) => (
            <ClassCard key={row.id} row={row} loaded={loaded} />
          ))}
        </ul>
      )}
      <p className="flex flex-wrap gap-x-5 gap-y-2">
        <TextLink href="/mark">Mark several classes</TextLink>
        <TextLink href={`/day/${now.date}`}>See other days</TextLink>
      </p>
    </>
  );
}
