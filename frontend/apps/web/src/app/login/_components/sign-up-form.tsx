"use client";

import { useForm } from "@tanstack/react-form";
import { toast } from "sonner";
import z from "zod";

import { Input } from "@axion/ui/components/input";
import { authClient } from "@/lib/auth-client";

import {
  EmailField,
  FormField,
  PasswordField,
  SubmitButton,
  inputCls,
} from "./form-fields";

const signupSchema = z.object({
  name: z.string().min(2, "Enter your full name"),
  email: z.email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export function SignUpForm({
  isPending,
  onSuccess,
}: {
  isPending: boolean;
  onSuccess: () => void;
}) {
  const form = useForm({
    defaultValues: { name: "", email: "", password: "" },
    onSubmit: async ({ value }) => {
      await authClient.signUp.email(
        {
          name: value.name.trim(),
          email: value.email,
          password: value.password,
        },
        {
          onSuccess,
          onError: (e) => {
            toast.error(e.error.message || e.error.statusText);
          },
        },
      );
    },
    validators: { onSubmit: signupSchema },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
      className="space-y-5"
    >
      <form.Field name="name">
        {(field) => (
          <FormField label="Full name" field={field}>
            <Input
              id={field.name}
              name={field.name}
              type="text"
              autoComplete="name"
              placeholder="Your full name"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              className={inputCls}
            />
          </FormField>
        )}
      </form.Field>
      <EmailField form={form} />
      <PasswordField form={form} />
      <form.Subscribe
        selector={(s) => ({
          canSubmit: s.canSubmit,
          isSubmitting: s.isSubmitting,
        })}
      >
        {({ canSubmit, isSubmitting }) => (
          <SubmitButton
            disabled={!canSubmit || isSubmitting || isPending}
            loading={isSubmitting}
          >
            Create my canvas
          </SubmitButton>
        )}
      </form.Subscribe>
    </form>
  );
}
