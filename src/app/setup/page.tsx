import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountFields } from "@/components/account-fields";
import { ActionForm, Field, Submit } from "@/components/form";
import { EntryPage } from "@/components/ui";
import { db } from "@/db";
import { hasAnyUser } from "@/lib/accounts";
import { config } from "@/lib/config";
import { setupAction } from "../auth-actions";

export const metadata: Metadata = { title: "Set up" };

export default async function SetupPage() {
  if (await hasAnyUser(db())) redirect("/sign-in");
  const { appName, setupCode, defaultTimezone } = config();
  return (
    <EntryPage
      appName={appName}
      title="Create the host account"
      note="This first account manages invites and settings. It's also your own student account."
    >
      <ActionForm action={setupAction}>
        {setupCode && (
          <Field
            name="setupCode"
            label="Setup code"
            autoComplete="off"
            hint="The SETUP_CODE value from the server's settings."
          />
        )}
        <AccountFields defaultTimezone={defaultTimezone} />
        <Submit>Create account</Submit>
      </ActionForm>
    </EntryPage>
  );
}
