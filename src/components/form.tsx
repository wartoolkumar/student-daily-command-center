"use client";

import {
  createContext,
  startTransition,
  useActionState,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { FormState } from "@/lib/forms";

type Action = (state: FormState, form: FormData) => Promise<FormState>;
const FormContext = createContext<{ state: FormState; pending: boolean }>({
  state: {},
  pending: false,
});

export const inputClass =
  "w-full rounded-lg border border-control bg-card px-3 py-2.5 text-base text-ink aria-invalid:border-danger";

/** A form that shows server messages and keeps what was typed when something is wrong. */
export function ActionForm({
  action,
  children,
  className = "grid gap-5",
}: {
  action: Action;
  children: ReactNode;
  className?: string;
}) {
  const [state, dispatch, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.fields) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);

  return (
    <FormContext value={{ state, pending }}>
      <form
        ref={form}
        action={dispatch}
        onSubmit={(event) => {
          // React clears a form after its action, which would discard the
          // student's input on an error. Without JavaScript, `action` still works.
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          startTransition(() => dispatch(data));
        }}
        noValidate
        className={className}
      >
        {children}
        <div aria-live="polite" className="grid gap-3 empty:hidden">
          {state.error && <p className="text-danger">{state.error}</p>}
          {state.success && <p>{state.success}</p>}
          {state.link && <CopyLink key={state.link} link={state.link} />}
        </div>
      </form>
    </FormContext>
  );
}

function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex gap-2">
      <input
        ref={input}
        readOnly
        value={link}
        aria-label="One-time link"
        className={`${inputClass} min-w-0`}
        onFocus={(event) => event.currentTarget.select()}
      />
      <button
        type="button"
        className="shrink-0 rounded-lg border border-control px-4 font-medium"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setCopied(true);
          } catch {
            // Browsers block the clipboard on plain HTTP, so select it instead.
            input.current?.select();
          }
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

type FieldProps = { name: string; label: string; hint?: ReactNode };

function useField(name: string, hint: ReactNode) {
  const id = useId();
  const error = useContext(FormContext).state.fields?.[name];
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ");
  return {
    error,
    control: {
      id,
      name,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": describedBy || undefined,
    },
    messages: (
      <>
        {hint && (
          <p id={`${id}-hint`} className="text-sm text-soft">
            {hint}
          </p>
        )}
        {error && (
          <p id={`${id}-error`} className="text-sm text-danger">
            {error}
          </p>
        )}
      </>
    ),
  };
}

export function Field({
  name,
  label,
  hint,
  ...input
}: FieldProps & Omit<React.ComponentProps<"input">, "name">) {
  const { control, messages } = useField(name, hint);
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={control.id} className="font-medium">
        {label}
      </label>
      <input {...input} {...control} className={inputClass} />
      {messages}
    </div>
  );
}

export function SelectField({
  name,
  label,
  hint,
  children,
  ...select
}: FieldProps & Omit<React.ComponentProps<"select">, "name">) {
  const { control, messages } = useField(name, hint);
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={control.id} className="font-medium">
        {label}
      </label>
      <select {...select} {...control} className={inputClass}>
        {children}
      </select>
      {messages}
    </div>
  );
}

/** Starts on the browser's own time zone unless the student already chose one. */
export function TimezoneField({ fallback, saved }: { fallback: string; saved?: string }) {
  const { control, messages } = useField("timezone", "Decides when your day starts.");
  const [zones, setZones] = useState([saved ?? fallback]);
  const [value, setValue] = useState(saved ?? fallback);

  useEffect(() => {
    const mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
    startTransition(() => {
      setZones([...new Set([...Intl.supportedValuesOf("timeZone"), mine, saved ?? fallback])].sort());
      if (!saved && mine) setValue(mine);
    });
  }, [fallback, saved]);

  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={control.id} className="font-medium">
        Time zone
      </label>
      <select
        {...control}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className={inputClass}
      >
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zone.replaceAll("_", " ")}
          </option>
        ))}
      </select>
      {messages}
    </div>
  );
}

const buttonStyles = {
  primary: "bg-brand text-on-brand",
  plain: "border border-control bg-card",
  danger: "border border-danger text-danger",
};

export function Submit({
  children,
  look = "primary",
}: {
  children: ReactNode;
  look?: keyof typeof buttonStyles;
}) {
  const { pending } = useContext(FormContext);
  return (
    <button
      type="submit"
      disabled={pending}
      className={`justify-self-start rounded-lg px-5 py-2.5 font-medium disabled:opacity-60 ${buttonStyles[look]}`}
    >
      {children}
    </button>
  );
}
