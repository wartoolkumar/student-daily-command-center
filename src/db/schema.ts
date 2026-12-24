import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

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
    /** Any date in a Week A, for alternating weeks. Null means the first week of term. */
    weekADate: text("week_a_date"),
    /** How far classes have been laid out, for terms without an end date. */
    laidOutUntil: text("laid_out_until"),
    createdAt: createdAt(),
  },
  (t) => [index("terms_user").on(t.userId)],
);

export const courses = sqliteTable(
  "courses",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    termId: text("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    weight: real("weight").notNull().default(1),
    /** Null means the term's own rule applies. */
    minPercent: real("min_percent"),
    absenceLimit: text("absence_limit", { enum: ["term", "none", "own"] })
      .notNull()
      .default("term"),
    maxAbsences: integer("max_absences"),
    /** Shares the percentage, threshold and limit of this other course. */
    combinedWithId: text("combined_with_id").references((): AnySQLiteColumn => courses.id, {
      onDelete: "set null",
    }),
    /** All sessions in the term, if the student knows better than the timetable. */
    plannedTotal: integer("planned_total"),
    /** For joining mid-term: what happened before `trackFrom`. */
    trackFrom: text("track_from"),
    heldBefore: integer("held_before").notNull().default(0),
    attendedBefore: integer("attended_before").notNull().default(0),
    medicalBefore: integer("medical_before").notNull().default(0),
    onDutyBefore: integer("on_duty_before").notNull().default(0),
    latesBefore: integer("lates_before").notNull().default(0),
    hiddenAt: integer("hidden_at"),
    createdAt: createdAt(),
  },
  (t) => [index("courses_user_term").on(t.userId, t.termId)],
);

/** A class that repeats in the timetable. */
export const slots = sqliteTable(
  "slots",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    /** 1 is Monday and 7 is Sunday. */
    weekday: integer("weekday").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    room: text("room"),
    weeks: text("weeks", { enum: ["every", "a", "b"] })
      .notNull()
      .default("every"),
    /** The first date these details apply to. Earlier classes stay as they were. */
    fromDate: text("from_date").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("slots_course").on(t.courseId)],
);

export const MARKS = ["present", "absent", "late", "medical", "on_duty"] as const;
export type Mark = (typeof MARKS)[number];

/** One class on one date. Timetable classes are laid out ahead; extras have no slot. */
export const classes = sqliteTable(
  "classes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    slotId: text("slot_id").references(() => slots.id, { onDelete: "set null" }),
    /** The date the timetable gave it, which stays the same if it moves. */
    slotDate: text("slot_date"),
    date: text("date").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    room: text("room"),
    cancelled: integer("cancelled", { mode: "boolean" }).notNull().default(false),
    movedFrom: text("moved_from"),
    /** Null until the student marks it. */
    mark: text("mark", { enum: MARKS }),
  },
  (t) => [
    uniqueIndex("classes_slot_date").on(t.slotId, t.slotDate),
    index("classes_user_date").on(t.userId, t.date),
    index("classes_course").on(t.courseId),
  ],
);

/** Holidays and exam weeks. Timetable classes inside one don't count. */
export const breaks = sqliteTable(
  "breaks",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    termId: text("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
  },
  (t) => [index("breaks_term").on(t.termId)],
);

/** Marks as they were before a change, so that it can be undone. */
export const undos = sqliteTable(
  "undos",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    setTo: text("set_to", { enum: MARKS }),
    before: text("before", { mode: "json" }).$type<[id: string, mark: Mark | null][]>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("undos_user").on(t.userId, t.createdAt)],
);

export type Course = typeof courses.$inferSelect;
export type Slot = typeof slots.$inferSelect;
export type ClassRow = typeof classes.$inferSelect;
export type Break = typeof breaks.$inferSelect;
export type User = typeof users.$inferSelect;
export type Term = typeof terms.$inferSelect;
export type Invite = typeof invites.$inferSelect;
