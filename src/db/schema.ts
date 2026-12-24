import { sql } from "drizzle-orm";
import { check, index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Times are stored as UTC milliseconds. Calendar dates are stored as YYYY-MM-DD text. */
const createdAt = () => integer("created_at").notNull();

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  isHost: integer("is_host", { mode: "boolean" }).notNull().default(false),
  timezone: text("timezone").notNull(),
  /** What this student's college calls a term, such as "Semester". */
  termWord: text("term_word"),
  termsPerYear: integer("terms_per_year"),
  createdAt: createdAt(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    /** SHA-256 of the cookie value, so a leaked database holds no usable sessions. */
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user").on(t.userId)],
);

export const invites = sqliteTable("invites", {
  id: text("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  label: text("label").notNull(),
  maxUses: integer("max_uses").notNull(),
  uses: integer("uses").notNull().default(0),
  expiresAt: integer("expires_at").notNull(),
  revokedAt: integer("revoked_at"),
  createdAt: createdAt(),
});

export const passwordResets = sqliteTable("password_resets", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
  usedAt: integer("used_at"),
  createdAt: createdAt(),
});

export const loginFailures = sqliteTable(
  "login_failures",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** SHA-256 of the email that was tried. */
    key: text("key").notNull(),
    at: integer("at").notNull(),
  },
  (t) => [index("login_failures_key_at").on(t.key, t.at)],
);

/** One row, created by the first migration. */
export const instance = sqliteTable(
  "instance",
  {
    id: integer("id").primaryKey(),
    openSignup: integer("open_signup", { mode: "boolean" }).notNull().default(false),
    singleUser: integer("single_user", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [check("instance_one_row", sql`${t.id} = 1`)],
);

export const LEAVE_RULES = ["excluded", "present", "absent"] as const;

export const terms = sqliteTable(
  "terms",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date"),
    archivedAt: integer("archived_at"),
    minPercent: real("min_percent").notNull(),
    /** Null means the college sets no limit. */
    maxAbsences: integer("max_absences"),
    medicalRule: text("medical_rule", { enum: LEAVE_RULES }).notNull(),
    onDutyRule: text("on_duty_rule", { enum: LEAVE_RULES }).notNull(),
    /** Sessions per term that keep the leave rule. Beyond it, leave counts as absent. */
    medicalCap: integer("medical_cap"),
    onDutyCap: integer("on_duty_cap"),
    /** Every Nth late arrival counts as an absence. Null turns the rule off. */
    latesPerAbsence: integer("lates_per_absence"),
    createdAt: createdAt(),
  },
  (t) => [index("terms_user").on(t.userId)],
);

export type User = typeof users.$inferSelect;
export type Term = typeof terms.$inferSelect;
export type Invite = typeof invites.$inferSelect;
