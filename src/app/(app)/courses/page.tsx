import type { Metadata } from "next";
import Link from "next/link";
import { AttendanceLine } from "@/components/attendance";
import { ActionForm, Field, Submit } from "@/components/form";
import { Card, NoTerm, PageTitle } from "@/components/ui";
import { loadPage } from "@/lib/page";
import { addCourseAction, hideCourseAction } from "../actions";

export const metadata: Metadata = { title: "Courses" };

export default async function CoursesPage({ searchParams }: PageProps<"/courses">) {
  const { loaded } = await loadPage((await searchParams).term);
  if (!loaded) return <NoTerm />;
  const hidden = loaded.courses.filter((c) => c.hiddenAt);
  const nameOf = (id: string) => loaded.courses.find((c) => c.id === id)!.name;
  return (
    <>
      <PageTitle note={loaded.term.name}>Courses</PageTitle>
      {loaded.active.length > 0 && (
        <ul className="grid gap-3">
          {loaded.active.map((course) => {
            const group = loaded.groupOf(course);
            return (
              <li key={course.id}>
                <Link
                  href={`/courses/${course.id}`}
                  className="grid gap-1 rounded-2xl border border-line bg-card p-4 sm:p-5"
                >
                  <span className="text-lg font-semibold">{course.name}</span>
                  {group !== course.id ? (
                    <span className="text-sm text-soft">Combined with {nameOf(group)}</span>
                  ) : (
                    <AttendanceLine
                      summary={loaded.summaryOf(course)!}
                      limits={loaded.limitsOf(course)}
                    />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Card title="Add a course">
        <ActionForm action={addCourseAction}>
          <input type="hidden" name="termId" value={loaded.term.id} />
          <Field name="name" label="Course name" hint="Add labs as their own course." />
          <Submit look="plain">Add course</Submit>
        </ActionForm>
      </Card>
      {hidden.length > 0 && (
        <Card title="Hidden courses">
          <p>These don&apos;t appear on Today or count towards anything. Their marks are kept.</p>
          <ul className="divide-y divide-line">
            {hidden.map((course) => (
              <li key={course.id} className="flex items-center justify-between gap-4 py-3">
                <span className="font-medium">{course.name}</span>
                <form action={hideCourseAction}>
                  <input type="hidden" name="id" value={course.id} />
                  <input type="hidden" name="on" value="0" />
                  <Submit look="plain">Restore</Submit>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
