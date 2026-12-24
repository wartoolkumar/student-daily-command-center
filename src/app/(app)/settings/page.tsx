import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, Submit, TimezoneField } from "@/components/form";
import { Card, PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { signOutAction } from "../../auth-actions";
import { deleteAccountAction, passwordAction, profileAction } from "../actions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  return (
    <>
      <PageTitle note={user.email}>Settings</PageTitle>
      <Card>
        <ul className="divide-y divide-line">
          <SettingsLink href="/terms" label="Terms" note="Dates and attendance rules" />
          {user.isHost && (
            <SettingsLink href="/host" label="Host" note="Invites, accounts and who can join" />
          )}
        </ul>
      </Card>
      <Card title="Profile">
        <ActionForm action={profileAction}>
          <Field name="name" label="Name" autoComplete="name" defaultValue={user.name} />
          <TimezoneField fallback={user.timezone} saved={user.timezone} />
          <Submit>Save profile</Submit>
        </ActionForm>
      </Card>
      <Card title="Password">
        <ActionForm action={passwordAction}>
          <Field
            name="current"
            label="Current password"
            type="password"
            autoComplete="current-password"
          />
          <Field
            name="password"
            label="New password"
            type="password"
            autoComplete="new-password"
            hint="At least 10 characters."
          />
          <Submit look="plain">Change password</Submit>
        </ActionForm>
      </Card>
      <Card title="Your data">
        <p>Download everything stored about you as a JSON file.</p>
        <a
          href="/export"
          download
          className="justify-self-start rounded-lg border border-control px-5 py-2.5 font-medium"
        >
          Download my data
        </a>
      </Card>
      <form action={signOutAction}>
        <Submit look="plain">Sign out</Submit>
      </form>
      <details className="rounded-2xl border border-line bg-card p-5 sm:p-6">
        <summary className="cursor-pointer font-medium">Delete my account</summary>
        <div className="mt-4">
          <ActionForm action={deleteAccountAction}>
            <p>This removes your account, terms and marks for good. It can&apos;t be undone.</p>
            <Field
              name="password"
              label="Confirm your password"
              type="password"
              autoComplete="current-password"
            />
            <Submit look="danger">Delete my account</Submit>
          </ActionForm>
        </div>
      </details>
    </>
  );
}

function SettingsLink({ href, label, note }: { href: string; label: string; note: string }) {
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <Link href={href} className="grid">
        <span className="font-medium text-brand underline">{label}</span>
        <span className="text-sm text-soft">{note}</span>
      </Link>
    </li>
  );
}
