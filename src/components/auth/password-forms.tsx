"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

const inputClass = "w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:bg-slate-50";

function useSubmit(run: (values: FormData) => Promise<{ error?: string; success?: string }>) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ error?: string; success?: string }>({});
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    busy.current = true;
    setPending(true);
    setResult({});
    try {
      const next = await run(new FormData(form));
      if (next.success) form.reset();
      setResult(next);
    } catch {
      setResult({ error: "Authentication could not be reached. Check your connection and try again." });
    } finally {
      setPending(false);
      busy.current = false;
    }
  }
  const messages = <>
    {result.error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm leading-5 text-red-700">{result.error}</p>}
    {result.success && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm leading-5 text-emerald-800">{result.success}</p>}
  </>;
  return { pending, onSubmit, messages };
}

export function ForgotPasswordForm() {
  const { pending, onSubmit, messages } = useSubmit(async values => {
    const callbackUrl = new URL("/auth/callback", window.location.origin);
    callbackUrl.searchParams.set("next", "/account/password");
    const { error } = await createClient().auth.resetPasswordForEmail(String(values.get("email") ?? "").trim(), { redirectTo: callbackUrl.toString() });
    if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") return { error: "Too many email requests. Wait a few minutes, then try again." };
    if (error) return { error: "The reset email could not be requested. Check the address and try again later." };
    // Same answer whether or not the address has an account, so the form can't be used to discover accounts.
    return { success: "If an account uses this address, a reset link is on its way. Open the newest link in this same browser; it expires after one hour." };
  });
  return (
    <div className="panel p-6 sm:p-8">
      <p className="text-[10px] font-bold tracking-[0.18em] text-emerald-700">ACCOUNT RECOVERY</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Forgot your password?</h1>
      <p className="mt-2 text-sm leading-6 text-slate-500">Enter your account email and we’ll send you a link to choose a new password.</p>
      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" disabled={pending} className={inputClass} />
        </div>
        {messages}
        <button type="submit" disabled={pending} className="primary-link w-full disabled:opacity-60">{pending ? "Sending…" : "Send reset link"}</button>
      </form>
      <p className="mt-4 text-center text-sm text-slate-500">
        Remembered it? <Link href="/login" className="font-semibold text-emerald-800 hover:underline">Sign in</Link>
      </p>
    </div>
  );
}

export function NewPasswordForm() {
  const [show, setShow] = useState(false);
  const { pending, onSubmit, messages } = useSubmit(async values => {
    const password = String(values.get("password") ?? "");
    if (password !== String(values.get("confirm") ?? "")) return { error: "The two passwords don’t match." };
    const { error } = await createClient().auth.updateUser({ password });
    if (error?.code === "same_password") return { error: "Choose a password different from your current one." };
    if (error?.code === "weak_password") return { error: "Choose a stronger password: at least 12 characters." };
    if (error?.code === "reauthentication_needed") return { error: "For security, sign out and use Forgot password? to get a fresh link." };
    if (error) return { error: "The password could not be changed. Try again, or request a new reset link." };
    return { success: "Your password was changed. Use it the next time you sign in." };
  });
  return (
    <section className="preference-section max-w-md">
      <form onSubmit={onSubmit} className="space-y-4">
        {(["password", "confirm"] as const).map(name => (
          <div key={name}>
            <label htmlFor={name} className="mb-1.5 block text-sm font-medium">{name === "password" ? "New password" : "Confirm new password"}</label>
            <input id={name} name={name} type={show ? "text" : "password"} required minLength={12} autoComplete="new-password" disabled={pending} className={inputClass} />
          </div>
        ))}
        <label className="flex items-center gap-2 text-sm text-slate-500"><input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)} /> Show passwords</label>
        <p className="text-xs text-slate-500">At least 12 characters.</p>
        {messages}
        <button type="submit" disabled={pending} className="primary-link w-full disabled:opacity-60">{pending ? "Saving…" : "Save new password"}</button>
      </form>
      <Link href="/account" className="text-button mt-4 inline-block">Back to My Account</Link>
    </section>
  );
}
