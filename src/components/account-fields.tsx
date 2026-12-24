import { Field, TimezoneField } from "./form";

export function AccountFields({ defaultTimezone }: { defaultTimezone: string }) {
  return (
    <>
      <Field name="name" label="Name" autoComplete="name" />
      <Field name="email" label="Email" type="email" autoComplete="email" />
      <Field
        name="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="At least 10 characters."
      />
      <TimezoneField fallback={defaultTimezone} />
    </>
  );
}
