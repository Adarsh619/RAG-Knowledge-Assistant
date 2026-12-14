"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { getSafeNextPath } from "@/lib/auth/redirect";
import { ResendConfirmationForm } from "./resend-confirmation-form";
import { Icon } from "@/components/ui/icon";

export function AuthForm({
  mode,
  next,
  confirmationFailed,
  accountDeleted,
}: {
  mode: "login" | "signup";
  next: string;
  confirmationFailed?: boolean;
  accountDeleted?: boolean;
}) {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(
    confirmationFailed
      ? "The email link could not be completed. It may have expired, been used already, or been opened in a different browser. Request a fresh link and open it in this same browser."
      : null,
  );
  const [success, setSuccess] = useState<string | null>(
    accountDeleted ? "Your account and all its data were deleted." : null,
  );
  const signingUp = mode === "signup";
  const destination = getSafeNextPath(next);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const email = String(values.get("email") ?? "").trim();
    const password = String(values.get("password") ?? "");
    submitting.current = true;
    setPending(true);
    setError(null);
    setSuccess(null);

    try {
      const supabase = createClient();
      if (signingUp) {
        const callbackUrl = new URL("/auth/callback", window.location.origin);
        callbackUrl.searchParams.set("next", destination);
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: callbackUrl.toString() },
        });
        if (signUpError) {
          setError(
            signUpError.code === "over_email_send_rate_limit"
              ? "The confirmation email limit was reached. Wait before trying again."
              : signUpError.code === "email_address_not_authorized"
                ? "This project's default email service only sends to project team addresses. Use your Supabase organization member email for this learning project."
                : signUpError.code === "weak_password"
                  ? "Choose a stronger password that meets the project's password policy."
                  : "Sign-up could not be completed. Check the email/password and try again. The project may restrict confirmation emails to its team members.",
          );
          return;
        }
        form.reset();
        if (!data.session) {
          setSuccess(
            "Check your email to confirm your account. Open the link in this same browser, then return here to sign in. If you already have an account, use Sign in.",
          );
          return;
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) {
          setError(
            signInError.code === "email_not_confirmed"
              ? "Confirm your email before signing in. If the link expired, use Resend confirmation email below."
              : "Sign-in failed. Check your email and password, then try again.",
          );
          return;
        }
      }
      // A full navigation clears stale protected pages and reads the new auth cookies.
      window.location.assign(destination);
    } catch {
      setError(
        "Authentication could not be reached. Check your connection and Supabase configuration, then try again.",
      );
    } finally {
      setPending(false);
      submitting.current = false;
    }
  }

  return (
    <div className="panel p-6 sm:p-8">
      <p className="text-[10px] font-bold tracking-[0.18em] text-emerald-700">
        YOUR KNOWLEDGE WORKSPACE
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
        {signingUp ? "Create your account" : "Welcome back"}
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-500">
        {signingUp
          ? "Create your private workspace for documents, grounded answers and saved conversations."
          : "Sign in to your dashboard, AI chat and document workspace."}
      </p>
      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            disabled={pending}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:bg-slate-50"
          />
        </div>
        <div>
          <div className="mb-1.5 flex items-baseline justify-between">
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
            {!signingUp && (
              <Link href="/forgot-password" className="text-xs font-semibold text-emerald-800 hover:underline">
                Forgot password?
              </Link>
            )}
          </div>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={signingUp ? 12 : undefined}
              autoComplete={signingUp ? "new-password" : "current-password"}
              disabled={pending}
              aria-describedby={signingUp ? "password-hint" : undefined}
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-4 pr-12 text-sm disabled:bg-slate-50"
            />
            <button
              type="button"
              onClick={() => setShowPassword(shown => !shown)}
              disabled={pending}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              aria-controls="password"
              title={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-500 hover:text-slate-900"
            >
              <Icon name={showPassword ? "eyeOff" : "eye"} width="18" height="18" />
            </button>
          </div>
          {signingUp && (
            <p id="password-hint" className="mt-2 text-xs text-slate-500">
              At least 12 characters.
            </p>
          )}
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-red-50 p-3 text-sm leading-5 text-red-700"
          >
            {error}
          </p>
        )}
        {success && (
          <p
            role="status"
            className="rounded-xl bg-emerald-50 p-3 text-sm leading-5 text-emerald-800"
          >
            {success}
          </p>
        )}
        {signingUp && (
          <p className="text-xs leading-5 text-slate-500">
            By creating an account you confirm you are 16 or older and agree to the{" "}
            <Link href="/terms" className="font-semibold text-emerald-800 hover:underline">Terms and privacy</Link>.
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="primary-link w-full disabled:opacity-60"
        >
          {pending
            ? signingUp
              ? "Creating account…"
              : "Signing in…"
            : signingUp
              ? "Create account"
              : "Sign in"}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-slate-500">
        {signingUp ? "Already have an account?" : "New to Groundwork?"}{" "}
        <Link
          href={`${signingUp ? "/login" : "/signup"}?next=${encodeURIComponent(destination)}`}
          className="font-semibold text-emerald-800 hover:underline"
        >
          {signingUp ? "Sign in" : "Create an account"}
        </Link>
      </p>
      {!signingUp && <ResendConfirmationForm next={destination} />}
      <p className="mt-4 border-t border-slate-100 pt-4 text-center text-xs leading-5 text-slate-400">
        Your documents and conversations belong to your account.
        <br />
        Answers are based on passages from your own documents, with sources you can check.
        <br />
        <Link href="/terms" className="hover:underline">Terms and privacy</Link>
      </p>
    </div>
  );
}
