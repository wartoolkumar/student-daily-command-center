"use server";

import { redirect } from "next/navigation";
import { db } from "@/db";
import { checkSignIn, createFirstAccount, resetPassword, signUp } from "@/lib/accounts";
import { startSession, stopSession } from "@/lib/auth";
import { config } from "@/lib/config";
import { accountForm, parseForm, resetForm, signInForm, type FormState } from "@/lib/forms";
import { sameSecret } from "@/lib/secrets";

export async function setupAction(_: FormState, form: FormData): Promise<FormState> {
  const { setupCode } = config();
  if (setupCode && !sameSecret(String(form.get("setupCode") ?? ""), setupCode)) {
    return {
      error: "Check the highlighted fields.",
      fields: { setupCode: "This doesn't match SETUP_CODE in the server's settings." },
    };
  }
  const { data, state } = parseForm(accountForm, form);
  if (state) return state;
  const result = await createFirstAccount(db(), data);
  if (!result.ok) return { error: result.error };
  await startSession(result.value);
  redirect("/onboarding");
}

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(accountForm, form);
  if (state) return state;
  const invite = form.get("invite");
  const result = await signUp(db(), data, typeof invite === "string" && invite ? invite : undefined);
  if (!result.ok) return { error: result.error };
  await startSession(result.value);
  redirect("/onboarding");
}

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(signInForm, form);
  if (state) return state;
  const result = await checkSignIn(db(), data.email, data.password);
  if (!result.ok) return { error: result.error };
  await startSession(result.value);
  redirect("/");
}

export async function signOutAction() {
  await stopSession();
  redirect("/sign-in");
}

export async function resetAction(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(resetForm, form);
  if (state) return state;
  const result = await resetPassword(db(), data.token, data.password);
  if (!result.ok) return { error: result.error };
  redirect("/sign-in?reset=done");
}
