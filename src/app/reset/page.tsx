import type { Metadata } from "next";
import { ActionForm, Field, Submit } from "@/components/form";
import { EntryPage } from "@/components/ui";
import { db } from "@/db";
import { resetIsUsable } from "@/lib/accounts";
import { config } from "@/lib/config";
import { resetAction } from "../auth-actions";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPage({ searchParams }: PageProps<"/reset">) {
  const { token } = await searchParams;
  const { appName } = config();
  if (typeof token !== "string" || !(await resetIsUsable(db(), token))) {
    return (
      <EntryPage appName={appName} title="This link no longer works">
        <p>Reset links work once, within 24 hours. Ask your host for a new one.</p>
      </EntryPage>
    );
  }
  return (
    <EntryPage
      appName={appName}
      title="Choose a new password"
      note="This signs you out on every device."
    >
      <ActionForm action={resetAction}>
        <input type="hidden" name="token" value={token} />
        <Field
          name="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters."
        />
        <Submit>Change password</Submit>
      </ActionForm>
    </EntryPage>
  );
}
