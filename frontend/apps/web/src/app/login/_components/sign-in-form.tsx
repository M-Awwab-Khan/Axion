"use client";

import { useForm } from "@tanstack/react-form";
import { toast } from "sonner";
import z from "zod";

import { authClient } from "@/lib/auth-client";

import { EmailField, PasswordField, SubmitButton } from "./form-fields";

const signinSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export function SignInForm({
  isPending,
  onSuccess,
}: {
  isPending: boolean;
  onSuccess: () => void;
}) {
  const form = useForm({
    defaultValues: { email: "", password: "" },
    onSubmit: async ({ value }) => {
      await authClient.signIn.email(
        { email: value.email, password: value.password },
        {
          onSuccess,
          onError: (e) => {
            toast.error(e.error.message || e.error.statusText);
          },
        },
      );
    },
    validators: { onSubmit: signinSchema },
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
            Open my canvas
          </SubmitButton>
        )}
      </form.Subscribe>
    </form>
  );
}
