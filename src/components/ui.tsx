import Link from "next/link";
import type { ReactNode } from "react";

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
      {title && <h2 className="text-lg font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

export function PageTitle({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <header className="grid gap-1">
      <h1 className="text-2xl font-semibold tracking-tight text-balance">{children}</h1>
      {note && <p className="text-soft text-pretty">{note}</p>}
    </header>
  );
}

/** The narrow page used before a student is signed in. */
export function EntryPage({
  appName,
  title,
  note,
  children,
}: {
  appName: string;
  title: string;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto grid max-w-md gap-6 px-4 py-10 sm:py-16">
      <p className="font-semibold text-brand">{appName}</p>
      <PageTitle note={note}>{title}</PageTitle>
      <Card>{children}</Card>
    </main>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-medium text-brand underline">
      {children}
    </Link>
  );
}

export function ButtonLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="justify-self-start rounded-lg bg-brand px-5 py-2.5 font-medium text-on-brand"
    >
      {children}
    </Link>
  );
}

/** Shown where a page needs a term and the student has none. */
export function NoTerm() {
  return (
    <Card title="Add a term first">
      <p>Courses and classes belong to a term, which sets the dates and attendance rules.</p>
      <ButtonLink href="/terms/new">Add a term</ButtonLink>
    </Card>
  );
}
