"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import * as accounts from "@/lib/accounts";
import { requireHost, requireUser, sessionToken, stopSession } from "@/lib/auth";
import { config } from "@/lib/config";
import {
  confirmForm,
  inviteForm,
  parseForm,
  passwordForm,
  profileForm,
  structureForm,
  termForm,
  type FormState,
} from "@/lib/forms";
import * as terms from "@/lib/terms";

const id = (form: FormData) => String(form.get("id") ?? "");

// ---------------------------------------------------------------- Terms

/** Onboarding saves the academic structure and the first term together. */
export async function onboardingAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const structure = parseForm(structureForm, form);
  const term = parseForm(termForm, form);
  if (structure.state || term.state) {
    return {
      error: "Check the highlighted fields.",
      fields: { ...term.state?.fields, ...structure.state?.fields },
    };
  }
  await terms.setAcademicStructure(db(), user.id, structure.data);
  await terms.createTerm(db(), user.id, term.data);
  redirect("/");
}

export async function createTermAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(termForm, form);
  if (state) return state;
  await terms.createTerm(db(), user.id, data);
  redirect("/terms");
}

export async function updateTermAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(termForm, form);
  if (state) return state;
  if (!(await terms.updateTerm(db(), user.id, id(form), data))) {
    return { error: "That term no longer exists." };
  }
  redirect("/terms");
}

export async function archiveTermAction(form: FormData) {
  const user = await requireUser();
  await terms.setTermArchived(db(), user.id, id(form), form.get("on") === "1");
  redirect("/terms");
}

export async function deleteTermAction(form: FormData) {
  const user = await requireUser();
  await terms.deleteTerm(db(), user.id, id(form));
  redirect("/terms");
}

export async function structureAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(structureForm, form);
  if (state) return state;
  await terms.setAcademicStructure(db(), user.id, data);
  revalidatePath("/", "layout");
  return { success: "Saved." };
}

// ---------------------------------------------------------------- Own account

export async function profileAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(profileForm, form);
  if (state) return state;
  await accounts.updateProfile(db(), user.id, data);
  revalidatePath("/", "layout");
  return { success: "Saved." };
}

export async function passwordAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(passwordForm, form);
  if (state) return state;
  const token = (await sessionToken()) ?? "";
  const result = await accounts.changePassword(db(), user, data.current, data.password, token);
  if (!result.ok) return { error: result.error };
  return { success: "Password changed. Your other devices are signed out." };
}

export async function deleteAccountAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(confirmForm, form);
  if (state) return state;
  const result = await accounts.deleteAccount(db(), user, data.password);
  if (!result.ok) return { error: result.error };
  await stopSession();
  redirect("/sign-in");
}

// ---------------------------------------------------------------- Host

export async function inviteAction(_: FormState, form: FormData): Promise<FormState> {
  await requireHost();
  const { data, state } = parseForm(inviteForm, form);
  if (state) return state;
  const result = await accounts.createInvite(db(), data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/host");
  return {
    success: "Copy this link now. It won't be shown again, and it works for 7 days.",
    link: `${config().appUrl}/sign-up?invite=${result.value}`,
  };
}

export async function revokeInviteAction(form: FormData) {
  await requireHost();
  await accounts.revokeInvite(db(), id(form));
  revalidatePath("/host");
}

export async function resetLinkAction(_: FormState, form: FormData): Promise<FormState> {
  await requireHost();
  const result = await accounts.createReset(db(), id(form));
  if (!result.ok) return { error: result.error };
  return {
    success: "Send this link privately. It works once, within 24 hours.",
    link: `${config().appUrl}/reset?token=${result.value}`,
  };
}

export async function removeAccountAction(_: FormState, form: FormData): Promise<FormState> {
  await requireHost();
  const result = await accounts.removeAccount(db(), id(form));
  if (!result.ok) return { error: result.error };
  revalidatePath("/host");
  return { success: "Account removed." };
}

export async function openSignupAction(_: FormState, form: FormData): Promise<FormState> {
  await requireHost();
  const result = await accounts.setOpenSignup(db(), form.get("on") === "1");
  if (!result.ok) return { error: result.error };
  revalidatePath("/host");
  return {};
}

export async function singleUserAction(_: FormState, form: FormData): Promise<FormState> {
  await requireHost();
  const result = await accounts.setSingleUser(db(), form.get("on") === "1");
  if (!result.ok) return { error: result.error };
  revalidatePath("/host");
  return {};
}
