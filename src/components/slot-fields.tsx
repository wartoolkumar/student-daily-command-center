"use client";

import { useState } from "react";
import type { Slot } from "@/db/schema";
import { WEEKDAYS } from "@/lib/dates";
import { Field, SelectField } from "./form";

export function CourseField({
  courses,
  chosen,
  canAdd,
}: {
  courses: { id: string; name: string }[];
  chosen?: string;
  canAdd?: boolean;
}) {
  const [value, setValue] = useState(chosen ?? courses[0]?.id ?? "");
  return (
    <>
      {courses.length > 0 && (
        <SelectField
          name="courseId"
          label="Course"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        >
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.name}
            </option>
          ))}
          {canAdd && <option value="">A new course</option>}
        </SelectField>
      )}
      {canAdd && value === "" && <Field name="name" label="New course name" />}
    </>
  );
}

export function TimeFields({
  startTime,
  endTime,
  room,
}: {
  startTime?: string;
  endTime?: string;
  room?: string | null;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4">
        <Field name="startTime" label="Starts" type="time" defaultValue={startTime} />
        <Field name="endTime" label="Ends" type="time" defaultValue={endTime} />
      </div>
      <Field name="room" label="Room (optional)" defaultValue={room ?? ""} />
    </>
  );
}

export function SlotFields({ slot, fromDate }: { slot?: Slot; fromDate: string }) {
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField name="weekday" label="Day" defaultValue={slot?.weekday ?? 1}>
          {WEEKDAYS.map((day, i) => (
            <option key={day} value={i + 1}>
              {day}
            </option>
          ))}
        </SelectField>
        <SelectField name="weeks" label="Weeks" defaultValue={slot?.weeks ?? "every"}>
          <option value="every">Every week</option>
          <option value="a">Week A only</option>
          <option value="b">Week B only</option>
        </SelectField>
      </div>
      <TimeFields startTime={slot?.startTime} endTime={slot?.endTime} room={slot?.room} />
      <Field
        name="fromDate"
        label="Applies from"
        type="date"
        defaultValue={fromDate}
        hint={
          slot
            ? "Earlier classes stay as they are. So does anything you've marked, moved or cancelled."
            : "Classes are added from this date."
        }
      />
    </>
  );
}
