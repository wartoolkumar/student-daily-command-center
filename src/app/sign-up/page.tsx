import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountFields } from "@/components/account-fields";
import { ActionForm, Submit } from "@/components/form";
import { EntryPage } from "@/components/ui";
import { db } from "@/db";
import { getInstance, hasAnyUser, inviteIsUsable } from "@/lib/accounts";
import { getUser } from "@/lib/auth";
import { config } from "@/lib/config";
import { signUpAction } from "../auth-actions";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  if (await getUser()) redirect("/");
  if (!(await hasAnyUser(db()))) redirect("/setup");
  const { invite } = await searchParams;
  const { appName, defaultTimezone } = config();
  const token = typeof invite === "string" ? invite : undefined;
  const allowed = token ? await inviteIsUsable(db(), token) : (await getInstance(db())).openSignup;

  if (!allowed) {
    return (
      <EntryPage appName={appName} title="You need an invite">
        <p>
          {token
            ? "This invite link has expired or been used up. Ask your host for a new one."
            : "Ask whoever hosts this app for an invite link."}
        </p>
        <Link href="/sign-in" className="font-medium text-brand underline">
          Sign in instead
        </Link>
      </EntryPage>
    );
  }

  return (
    <EntryPage
      appName={appName}
      title="Create your account"
      note="This is a personal tracker, not your college's official record."
    >
      <ActionForm action={signUpAction}>
        {token && <input type="hidden" name="invite" value={token} />}
        <AccountFields defaultTimezone={defaultTimezone} />
        <p className="text-sm text-soft">
          Other students can&apos;t see your data. Whoever runs the server can open its database and
          backups, so only join an install run by someone you trust.
        </p>
        <Submit>Create account</Submit>
      </ActionForm>
    </EntryPage>
  );
}
