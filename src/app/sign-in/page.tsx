import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Field, Submit } from "@/components/form";
import { EntryPage } from "@/components/ui";
import { db } from "@/db";
import { getInstance, hasAnyUser } from "@/lib/accounts";
import { getUser } from "@/lib/auth";
import { config } from "@/lib/config";
import { signInAction } from "../auth-actions";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  if (await getUser()) redirect("/");
  if (!(await hasAnyUser(db()))) redirect("/setup");
  const { reset } = await searchParams;
  const { openSignup } = await getInstance(db());
  return (
    <EntryPage
      appName={config().appName}
      title="Sign in"
      note={reset ? "Your password is changed. Sign in with the new one." : undefined}
    >
      <ActionForm action={signInAction}>
        <Field name="email" label="Email" type="email" autoComplete="username" />
        <Field
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          hint="Forgotten it? Ask whoever hosts this app for a reset link."
        />
        <Submit>Sign in</Submit>
      </ActionForm>
      {openSignup && (
        <p>
          New here?{" "}
          <Link href="/sign-up" className="font-medium text-brand underline">
            Create an account
          </Link>
        </p>
      )}
    </EntryPage>
  );
}
