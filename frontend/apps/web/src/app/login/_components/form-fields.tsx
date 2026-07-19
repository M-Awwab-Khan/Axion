"use client";

import { ArrowRight } from "lucide-react";

import { Button } from "@axion/ui/components/button";
import { Input } from "@axion/ui/components/input";
import { Label } from "@axion/ui/components/label";

export const inputCls =
  "h-12 rounded-2xl border-2 border-[#25211b] bg-[#fff7df] px-4 font-sans text-base font-bold shadow-[0_4px_0_#25211b] focus:border-[#7c5cff] focus:shadow-[0_4px_0_#7c5cff]";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function FormField({
  label,
  field,
  children,
}: {
  label: string;
  field: any;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={field.name} className="font-black text-[#25211b]">
        {label}
      </Label>
      {children}
      {field.state.meta.errors.map((e: { message?: string }, i: number) => (
        <p key={i} className="text-sm font-bold text-red-600">
          {e?.message}
        </p>
      ))}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function EmailField({ form }: { form: any }) {
  return (
    <form.Field name="email">
      {(field: any) => (
        <FormField label="Email" field={field}>
          <Input
            id={field.name}
            name={field.name}
            type="email"
            autoComplete="email"
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              field.handleChange(e.target.value)
            }
            className={inputCls}
          />
        </FormField>
      )}
    </form.Field>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function PasswordField({ form }: { form: any }) {
  return (
    <form.Field name="password">
      {(field: any) => (
        <FormField label="Password" field={field}>
          <Input
            id={field.name}
            name={field.name}
            type="password"
            autoComplete="current-password"
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              field.handleChange(e.target.value)
            }
            className={inputCls}
          />
        </FormField>
      )}
    </form.Field>
  );
}

export function SubmitButton({
  disabled,
  loading,
  children,
}: {
  disabled: boolean;
  loading: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="submit"
      disabled={disabled}
      className="h-12 w-full rounded-full bg-[#7c5cff] px-5 font-black text-white shadow-[0_7px_0_#25211b] hover:-translate-y-0.5 hover:bg-[#674bf2]"
    >
      {loading ? "One moment…" : children}
      {!loading && <ArrowRight className="size-4" />}
    </Button>
  );
}
