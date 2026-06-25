"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Chrome, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useForm } from "@tanstack/react-form";
import z from "zod";

import { Button } from "@axion/ui/components/button";
import { Input } from "@axion/ui/components/input";
import { Label } from "@axion/ui/components/label";

import { authClient } from "@/lib/auth-client";

export default function LoginPage() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { isPending } = authClient.useSession();

  const form = useForm({
    defaultValues: {
      email: "",
      password: "",
    },
    onSubmit: async ({ value }) => {
      await authClient.signIn.email(
        {
          email: value.email,
          password: value.password,
        },
        {
          onSuccess: () => {
            router.push("/dashboard");
            toast.success("Welcome back");
          },
          onError: (error) => {
            toast.error(error.error.message || error.error.statusText);
          },
        },
      );
    },
    validators: {
      onSubmit: z.object({
        email: z.email("Enter a valid email address"),
        password: z.string().min(8, "Password must be at least 8 characters"),
      }),
    },
  });

  async function signInWithGoogle() {
    await authClient.signIn.social(
      {
        provider: "google",
        callbackURL: "/dashboard",
      },
      {
        onError: (error) => {
          toast.error(error.error.message || error.error.statusText);
        },
      },
    );
  }

  return (
    <main className="relative grid min-h-svh overflow-x-clip bg-[#fff7df] px-4 py-6 text-[#25211b] selection:bg-[#ff8bb3]/40 sm:px-6 lg:px-8">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_12%_10%,#ffb4d1_0_10rem,transparent_23rem),radial-gradient(circle_at_88%_18%,#8ce8ff_0_11rem,transparent_25rem),radial-gradient(circle_at_48%_92%,#b5f7a8_0_11rem,transparent_26rem)] opacity-80" />

      <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-2 text-sm font-black shadow-[0_5px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5">
          <ArrowLeft className="size-4" />
          Back to canvas
        </Link>
      </div>

      <section className="mx-auto grid w-full max-w-6xl items-center gap-8 py-8 lg:grid-cols-[0.95fr_1.05fr]">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 20 }}
          animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="hidden lg:block"
        >
          <p className="mb-5 inline-flex rounded-full bg-[#b8f7d4] px-4 py-2 text-sm font-black ring-2 ring-[#25211b]">
            Pick up where your notes left off
          </p>
          <h1 className="max-w-xl font-[var(--font-baloo)] text-6xl font-black leading-[0.92] tracking-[-0.05em] text-[#25211b]">
            your study desk is waiting.
          </h1>
          <p className="mt-6 max-w-xl font-[var(--font-nunito)] text-xl font-semibold leading-8 text-[#5c5145]">
            Sign in to reopen your canvas, keep your questions in context, and continue from the last idea you were working through.
          </p>
          <motion.div
            animate={reduceMotion ? undefined : { rotate: [-2, 2, -2], y: [0, -10, 0] }}
            transition={{ duration: 4.5, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }}
            className="mt-10 max-w-md rounded-[2rem] bg-[#ffe38a] p-6 shadow-[0_9px_0_#25211b] ring-2 ring-[#25211b]"
          >
            <Sparkles className="mb-5 size-8 text-[#7c5cff]" />
            <p className="font-[var(--font-baloo)] text-3xl font-black leading-none">Today&apos;s next question</p>
            <p className="mt-3 font-[var(--font-nunito)] text-lg font-bold leading-7 text-[#5c5145]">Can you show me why the tangent line touches only one tiny moment?</p>
          </motion.div>
        </motion.div>

        <motion.div
          initial={reduceMotion ? false : { opacity: 0, scale: 0.97, rotate: 1 }}
          animate={reduceMotion ? undefined : { opacity: 1, scale: 1, rotate: -1 }}
          transition={{ duration: 0.55, delay: 0.05 }}
          className="mx-auto w-full max-w-md rounded-[2.25rem] bg-white/90 p-5 shadow-[0_12px_0_#25211b] ring-2 ring-[#25211b] sm:p-7"
        >
          <div className="mb-7 rounded-[1.75rem] bg-[#ffc4df] p-5 ring-2 ring-[#25211b]">
            <p className="font-[var(--font-baloo)] text-4xl font-black leading-none tracking-[-0.04em]">log back in</p>
            <p className="mt-2 font-[var(--font-nunito)] text-base font-bold leading-6 text-[#5c5145]">Your canvas, notes, and visual explanations are saved here.</p>
          </div>

          <Button
            type="button"
            onClick={signInWithGoogle}
            disabled={isPending}
            className="h-12 w-full rounded-full border-2 border-[#25211b] bg-white font-black text-[#25211b] shadow-[0_5px_0_#8ce8ff] hover:-translate-y-0.5 hover:bg-white"
          >
            <Chrome className="size-4" />
            Continue with Google
          </Button>

          <div className="my-6 flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#7a6b5c]">
            <span className="h-0.5 flex-1 bg-[#25211b]/20" />
            or email
            <span className="h-0.5 flex-1 bg-[#25211b]/20" />
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              form.handleSubmit();
            }}
            className="space-y-5"
          >
            <form.Field name="email">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name} className="font-black text-[#25211b]">Email</Label>
                  <Input
                    id={field.name}
                    name={field.name}
                    type="email"
                    autoComplete="email"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    className="h-12 rounded-2xl border-2 border-[#25211b] bg-[#fff7df] px-4 font-[var(--font-nunito)] text-base font-bold shadow-[0_4px_0_#25211b]"
                  />
                  {field.state.meta.errors.map((error) => (
                    <p key={error?.message} className="font-[var(--font-nunito)] text-sm font-bold text-red-600">
                      {error?.message}
                    </p>
                  ))}
                </div>
              )}
            </form.Field>

            <form.Field name="password">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name} className="font-black text-[#25211b]">Password</Label>
                  <Input
                    id={field.name}
                    name={field.name}
                    type="password"
                    autoComplete="current-password"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    className="h-12 rounded-2xl border-2 border-[#25211b] bg-[#fff7df] px-4 font-[var(--font-nunito)] text-base font-bold shadow-[0_4px_0_#25211b]"
                  />
                  {field.state.meta.errors.map((error) => (
                    <p key={error?.message} className="font-[var(--font-nunito)] text-sm font-bold text-red-600">
                      {error?.message}
                    </p>
                  ))}
                </div>
              )}
            </form.Field>

            <form.Subscribe selector={(state) => ({ canSubmit: state.canSubmit, isSubmitting: state.isSubmitting })}>
              {({ canSubmit, isSubmitting }) => (
                <Button
                  type="submit"
                  disabled={!canSubmit || isSubmitting || isPending}
                  className="h-12 w-full rounded-full bg-[#7c5cff] px-5 font-black text-white shadow-[0_7px_0_#25211b] hover:-translate-y-0.5 hover:bg-[#674bf2]"
                >
                  {isSubmitting ? "Opening canvas..." : "Open my canvas"}
                  <ArrowRight className="size-4" />
                </Button>
              )}
            </form.Subscribe>
          </form>
        </motion.div>
      </section>
    </main>
  );
}
