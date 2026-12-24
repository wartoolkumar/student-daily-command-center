import type { Metadata } from "next";
import { ActionForm, Field, Submit } from "@/components/form";
import { Card, PageTitle } from "@/components/ui";
import { db } from "@/db";
import { getInstance, listAccounts, listInvites } from "@/lib/accounts";
import { requireHost } from "@/lib/auth";
import { formatInstant } from "@/lib/dates";
import {
  inviteAction,
  openSignupAction,
  removeAccountAction,
  resetLinkAction,
  revokeInviteAction,
  singleUserAction,
} from "../actions";

export const metadata: Metadata = { title: "Host" };

export default async function HostPage() {
  const host = await requireHost();
  const [settings, accounts, invites] = await Promise.all([
    getInstance(db()),
    listAccounts(db()),
    listInvites(db()),
  ]);
  return (
    <>
      <PageTitle note="Manage who can join. You can't see other students' attendance here.">
        Host
      </PageTitle>

      {!settings.singleUser && (
        <Card title="Invite students">
          <ActionForm action={inviteAction}>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field name="label" label="Who is it for?" placeholder="My class group" />
              <Field
                name="maxUses"
                label="How many can join with it?"
                inputMode="numeric"
                defaultValue="1"
              />
            </div>
            <Submit>Create invite link</Submit>
          </ActionForm>
          {invites.length > 0 && (
            <ul className="divide-y divide-line border-t border-line">
              {invites.map((invite) => (
                <li key={invite.id} className="flex items-center justify-between gap-4 py-3">
                  <span>
                    <span className="font-medium">{invite.label}</span>
                    <span className="block text-sm text-soft">
                      {invite.uses} of {invite.maxUses} used, ends{" "}
                      {formatInstant(invite.expiresAt, host.timezone)}
                    </span>
                  </span>
                  <form action={revokeInviteAction}>
                    <input type="hidden" name="id" value={invite.id} />
                    <Submit look="plain">Cancel</Submit>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card title="Accounts">
        <ul className="divide-y divide-line">
          {accounts.map((account) => (
            <li key={account.id} className="grid gap-3 py-4 first:pt-0 last:pb-0">
              <div>
                <p className="font-medium">
                  {account.name}
                  {account.isHost && <span className="font-normal text-soft"> (host)</span>}
                </p>
                <p className="text-sm break-all text-soft">{account.email}</p>
              </div>
              {!account.isHost && (
                <details>
                  <summary className="cursor-pointer text-brand">
                    Manage<span className="sr-only"> {account.name}</span>
                  </summary>
                  <div className="mt-4 grid gap-5">
                    <ActionForm action={resetLinkAction} className="grid gap-3">
                      <input type="hidden" name="id" value={account.id} />
                      <Submit look="plain">Create password reset link</Submit>
                    </ActionForm>
                    <ActionForm action={removeAccountAction} className="grid gap-3">
                      <input type="hidden" name="id" value={account.id} />
                      <p className="text-sm">
                        Removing {account.name} deletes everything they&apos;ve saved.
                      </p>
                      <Submit look="danger">Remove account</Submit>
                    </ActionForm>
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Who can join">
        {!settings.singleUser && (
          <ActionForm action={openSignupAction} className="grid gap-3">
            <input type="hidden" name="on" value={settings.openSignup ? "0" : "1"} />
            <p>
              {settings.openSignup
                ? "Anyone who can open this app can create an account."
                : "Only people with an invite link can create an account."}
            </p>
            <Submit look="plain">
              {settings.openSignup ? "Require invites" : "Open sign-up to anyone"}
            </Submit>
          </ActionForm>
        )}
        <ActionForm action={singleUserAction} className="grid gap-3">
          <input type="hidden" name="on" value={settings.singleUser ? "0" : "1"} />
          <p>
            {settings.singleUser
              ? "Single-user mode is on, so nobody else can join."
              : "Single-user mode closes sign-up and invites. It needs exactly one account."}
          </p>
          <Submit look="plain">
            {settings.singleUser ? "Turn off single-user mode" : "Turn on single-user mode"}
          </Submit>
        </ActionForm>
      </Card>
    </>
  );
}
