"use client";

import { authClient } from "@jf/auth/client";
import { newPasswordProblem } from "@jf/auth/password-rules";
import { TextInput } from "@jf/ui";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { AuthPage, SUBMIT } from "../_components/auth-page";

/** Where the email's link lands, with `?token=`, or `?error=INVALID_TOKEN` once used or expired. */
function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [next, setNext] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [expired, setExpired] = useState(!token || searchParams.get("error") !== null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    const problem = newPasswordProblem(next, confirmation);
    if (problem) {
      setError(problem);
      return;
    }
    setLoading(true);
    setError("");
    const { error: resetError } = await authClient.resetPassword({ newPassword: next, token });
    setLoading(false);
    if (resetError) {
      if (resetError.code === "INVALID_TOKEN") setExpired(true);
      else setError(resetError.message ?? "The password couldn't be changed");
      return;
    }
    setDone(true);
  }

  if (expired) {
    return (
      <>
        <h1 className="mb-1 text-2xl font-semibold text-(--text)">This link has expired</h1>
        <p className="text-sm text-(--text-secondary)">
          A reset link works for 30 minutes, once. Ask for a new one.
        </p>
        <Link href="/forgot-password" className={`${SUBMIT} flex items-center justify-center`}>
          Send a new link
        </Link>
      </>
    );
  }

  if (done) {
    return (
      <>
        <h1 className="mb-1 text-2xl font-semibold text-(--text)">Password changed</h1>
        <p className="text-sm text-(--text-secondary)">
          Every device was signed out. Sign in with your new password.
        </p>
        <Link href="/login" className={`${SUBMIT} flex items-center justify-center`}>
          Sign in
        </Link>
      </>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <h1 className="mb-1 text-2xl font-semibold text-(--text)">Choose a new password</h1>
      {error && <p className="text-sm text-(--red-500)">{error}</p>}
      <TextInput
        type="password"
        placeholder="New password"
        value={next}
        onChange={setNext}
        autoComplete="new-password"
        required
      />
      <TextInput
        type="password"
        placeholder="New password, again"
        value={confirmation}
        onChange={setConfirmation}
        autoComplete="new-password"
        required
      />
      <button type="submit" disabled={loading} className={SUBMIT}>
        {loading ? "Saving…" : "Save the new password"}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthPage>
      <ResetPasswordForm />
    </AuthPage>
  );
}
