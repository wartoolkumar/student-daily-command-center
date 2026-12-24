"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import * as accounts from "@/lib/accounts";
import { requireHost, requireUser, sessionToken, stopSession } from "@/lib/auth";
import { config } from "@/lib/config";
import { nowIn } from "@/lib/dates";
import {
  breakForm,
  bulkForm,
  confirmForm,
  courseForm,
  courseNameForm,
  inviteForm,
  oneClassForm,
  parseForm,
  passwordForm,
  profileForm,
  slotForm,
  structureForm,
  termForm,
  type FormState,
} from "@/lib/forms";
import { MARKS, type Mark, type User } from "@/db/schema";
import * as terms from "@/lib/terms";
import * as timetable from "@/lib/timetable";

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const id = (form: FormData) => field(form, "id");
const today = (user: User) => nowIn(user.timezone).date;
const refresh = () => revalidatePath("/", "layout");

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
  await timetable.layOutTerm(db(), user.id, id(form), today(user));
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

// ---------------------------------------------------------------- Courses and timetable

export async function addCourseAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(courseNameForm, form);
  if (state) return state;
  if (!(await timetable.addCourse(db(), user.id, field(form, "termId"), data.name))) {
    return { error: "That term no longer exists." };
  }
  refresh();
  return { success: `Added ${data.name}.` };
}

export async function updateCourseAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(courseForm, form);
  if (state) return state;
  const problem = await timetable.updateCourse(db(), user.id, id(form), data, today(user));
  if (problem) return { error: problem };
  refresh();
  return { success: "Saved." };
}

export async function hideCourseAction(form: FormData) {
  const user = await requireUser();
  await timetable.setCourseHidden(db(), user.id, id(form), form.get("on") === "1");
  refresh();
}

export async function deleteCourseAction(form: FormData) {
  const user = await requireUser();
  await timetable.deleteCourse(db(), user.id, id(form));
  redirect("/courses");
}

/** Adds a weekly class, creating its course first if it's new. */
export async function addSlotAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const isNew = field(form, "courseId") === "";
  const slot = parseForm(slotForm, form);
  const name = isNew ? parseForm(courseNameForm, form) : null;
  if (slot.state || name?.state) {
    return {
      error: "Check the highlighted fields.",
      fields: { ...slot.state?.fields, ...name?.state?.fields },
    };
  }
  const courseId = name
    ? await timetable.addCourse(db(), user.id, field(form, "termId"), name.data.name)
    : field(form, "courseId");
  if (
    !courseId ||
    !(await timetable.addSlot(db(), user.id, courseId, slot.data, today(user)))
  ) {
    return { error: "That course or term no longer exists." };
  }
  redirect(`/timetable?term=${encodeURIComponent(field(form, "termId"))}`);
}

export async function updateSlotAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(slotForm, form);
  if (state) return state;
  if (!(await timetable.updateSlot(db(), user.id, id(form), data, today(user)))) {
    return { error: "That class no longer exists." };
  }
  redirect(`/timetable?term=${encodeURIComponent(field(form, "termId"))}`);
}

export async function deleteSlotAction(form: FormData) {
  const user = await requireUser();
  await timetable.deleteSlot(db(), user.id, id(form), today(user));
  redirect(`/timetable?term=${encodeURIComponent(field(form, "termId"))}`);
}

export async function addBreakAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(breakForm, form);
  if (state) return state;
  if (!(await timetable.addBreak(db(), user.id, field(form, "termId"), data))) {
    return { error: "That term no longer exists." };
  }
  refresh();
  return { success: `Added ${data.name}.` };
}

export async function deleteBreakAction(form: FormData) {
  const user = await requireUser();
  await timetable.deleteBreak(db(), user.id, id(form));
  refresh();
}

// ---------------------------------------------------------------- Single classes and marks

export async function markAction(classId: string, mark: Mark | null) {
  const user = await requireUser();
  // This can be called with anything from a browser, so check it here.
  if (typeof classId !== "string" || (mark !== null && !MARKS.includes(mark))) return;
  await timetable.markClass(db(), user.id, classId, mark);
  refresh();
}

export async function bulkMarkAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(bulkForm, form);
  if (state) return state;
  const count = await timetable.bulkMark(db(), user.id, field(form, "termId"), data);
  refresh();
  return count
    ? {}
    : { error: "Nothing to change. Those dates have no classes, or they're already marked." };
}

export async function undoAction(form: FormData) {
  const user = await requireUser();
  await timetable.undoMarks(db(), user.id, id(form));
  refresh();
}

export async function addExtraAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(oneClassForm, form);
  if (state) return state;
  if (!(await timetable.addExtraClass(db(), user.id, field(form, "courseId"), data))) {
    return { error: "Choose a course.", fields: { courseId: "Choose a course." } };
  }
  redirect(`/day/${data.date}`);
}

export async function moveClassAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { data, state } = parseForm(oneClassForm, form);
  if (state) return state;
  if (!(await timetable.moveClass(db(), user.id, id(form), data))) {
    return { error: "That class no longer exists." };
  }
  redirect(`/day/${data.date}`);
}

export async function cancelClassAction(form: FormData) {
  const user = await requireUser();
  await timetable.setCancelled(db(), user.id, id(form), form.get("on") === "1");
  refresh();
}

export async function deleteExtraAction(form: FormData) {
  const user = await requireUser();
  await timetable.deleteExtraClass(db(), user.id, id(form));
  redirect("/");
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
