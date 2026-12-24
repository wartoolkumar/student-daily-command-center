import type { Term } from "@/db/schema";
import { Field, SelectField } from "./form";

export function StructureFields({
  termWord,
  termsPerYear,
}: {
  termWord?: string | null;
  termsPerYear?: number | null;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field
        name="termWord"
        label="What does your college call a term?"
        placeholder="Semester, trimester, term"
        defaultValue={termWord ?? ""}
      />
      <Field
        name="termsPerYear"
        label="How many in a year?"
        inputMode="numeric"
        placeholder="2"
        defaultValue={termsPerYear ?? ""}
      />
    </div>
  );
}

function LeaveRule({ name, label, value }: { name: string; label: string; value: string }) {
  return (
    <SelectField name={name} label={label} defaultValue={value}>
      <option value="excluded">Leaves the total</option>
      <option value="present">Counts as present</option>
      <option value="absent">Counts as absent</option>
    </SelectField>
  );
}

export function TermFields({ term }: { term?: Term }) {
  return (
    <>
      <Field
        name="name"
        label="Name of this term"
        placeholder="Semester 1"
        defaultValue={term?.name}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="startDate" label="First day" type="date" defaultValue={term?.startDate} />
        <Field
          name="endDate"
          label="Last day (optional)"
          type="date"
          defaultValue={term?.endDate ?? ""}
          hint="Needed to work out skips left this term."
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          name="minPercent"
          label="Minimum attendance (%)"
          inputMode="decimal"
          defaultValue={term?.minPercent}
          hint="Use your college's rule. You'll be able to change it per course."
        />
        <Field
          name="maxAbsences"
          label="Maximum absences (optional)"
          inputMode="numeric"
          defaultValue={term?.maxAbsences ?? ""}
          hint="Sessions missed per course. Leave blank for no limit."
        />
      </div>
      <details className="rounded-lg border border-line p-4" open={Boolean(term)}>
        <summary className="cursor-pointer font-medium">
          Leave, late arrivals and alternating weeks
        </summary>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <LeaveRule
            name="medicalRule"
            label="Medical leave"
            value={term?.medicalRule ?? "excluded"}
          />
          <Field
            name="medicalCap"
            label="Medical leave cap (optional)"
            inputMode="numeric"
            defaultValue={term?.medicalCap ?? ""}
            hint="Sessions per term. Extra leave counts as absent."
          />
          <LeaveRule name="onDutyRule" label="On-duty leave" value={term?.onDutyRule ?? "present"} />
          <Field
            name="onDutyCap"
            label="On-duty leave cap (optional)"
            inputMode="numeric"
            defaultValue={term?.onDutyCap ?? ""}
            hint="Sessions per term. Extra leave counts as absent."
          />
          <Field
            name="latesPerAbsence"
            label="Lates that equal one absence (optional)"
            inputMode="numeric"
            defaultValue={term?.latesPerAbsence ?? ""}
            hint="Leave blank if late arrivals count as present."
          />
          <Field
            name="weekADate"
            label="A date in Week A (optional)"
            type="date"
            defaultValue={term?.weekADate ?? ""}
            hint="For timetables that alternate. Otherwise the first week is Week A."
          />
        </div>
      </details>
    </>
  );
}
