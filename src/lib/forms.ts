import { z } from "zod";
import { LEAVE_RULES } from "@/db/schema";

/** What a form action returns. Shared by the server and the browser. */
export type FormState = {
  error?: string;
  fields?: Record<string, string>;
  success?: string;
  /** A one-time link, shown once because only its hash is stored. */
  link?: string;
};

const text = (label: string, max = 80) =>
  z.string().trim().min(1, `Enter ${label}.`).max(max, `Use ${max} characters or fewer.`);

const timezone = z.string().refine((value) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value !== "";
  } catch {
    return false;
  }
}, "Choose a time zone from the list.");

const password = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(200, "Use 200 characters or fewer.");

const wholeNumber = (min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, "Enter a whole number.")
    .transform(Number)
    .pipe(
      z.number().min(min, `Enter ${min} or more.`).max(max, `Enter ${max} or less.`),
    );

/** Turns a blank field into null, and otherwise reports the inner check's own message. */
function optional<T extends z.ZodType<unknown, string>>(inner: T) {
  return z.string().transform((value, ctx): z.output<T> | null => {
    if (value.trim() === "") return null;
    const result = inner.safeParse(value);
    if (result.success) return result.data;
    ctx.addIssue({ code: "custom", message: result.error.issues[0]!.message });
    return z.NEVER;
  });
}

const date = z.iso.date("Enter a valid date.");

export const accountForm = z.object({
  name: text("your name"),
  email: z.string().trim().max(254).pipe(z.email("Enter a valid email address.")),
  password,
  timezone,
});

export const signInForm = z.object({
  email: z.string().trim().min(1, "Enter your email."),
  password: z.string().min(1, "Enter your password.").max(200),
});

export const profileForm = z.object({ name: text("your name"), timezone });
export const passwordForm = z.object({
  current: z.string().min(1, "Enter your current password.").max(200),
  password,
});
export const resetForm = z.object({ token: z.string().min(1).max(200), password });
export const confirmForm = z.object({
  password: z.string().min(1, "Enter your password.").max(200),
});
export const inviteForm = z.object({
  label: text("a label, such as a class or hostel", 60),
  maxUses: wholeNumber(1, 500),
});

export const structureForm = z.object({
  termWord: text("what your college calls a term", 30),
  termsPerYear: wholeNumber(1, 12),
});

const leaveRule = z.enum(LEAVE_RULES, "Choose how this leave counts.");

export const termForm = z
  .object({
    name: text("a name"),
    startDate: date,
    endDate: optional(date),
    minPercent: z
      .string()
      .trim()
      .min(1, "Enter your college's minimum attendance.")
      .regex(/^\d+(\.\d{1,2})?$/, "Enter a number such as 80 or 66.67.")
      .transform(Number)
      .pipe(z.number().min(0, "Enter 0 or more.").max(100, "Enter 100 or less.")),
    maxAbsences: optional(wholeNumber(0, 1000)),
    medicalRule: leaveRule,
    onDutyRule: leaveRule,
    medicalCap: optional(wholeNumber(0, 1000)),
    onDutyCap: optional(wholeNumber(0, 1000)),
    latesPerAbsence: optional(wholeNumber(1, 100)),
  })
  .refine((t) => !t.endDate || t.endDate >= t.startDate, {
    path: ["endDate"],
    message: "The end date must be on or after the start date.",
  });

export type TermInput = z.output<typeof termForm>;

/** Checks a submitted form and turns any problems into messages per field. */
export function parseForm<T extends z.ZodType>(
  schema: T,
  data: FormData,
): { data: z.output<T>; state?: undefined } | { data?: undefined; state: FormState } {
  const values = Object.fromEntries([...data].filter(([, v]) => typeof v === "string"));
  const result = schema.safeParse(values);
  if (result.success) return { data: result.data };
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    fields[String(issue.path[0] ?? "")] ??= issue.message;
  }
  return { state: { error: "Check the highlighted fields.", fields } };
}
