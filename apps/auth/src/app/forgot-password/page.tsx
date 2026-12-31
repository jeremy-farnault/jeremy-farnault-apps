"use client";

import { authClient } from "@jf/auth/client";
import { TextInput } from "@jf/ui";
import Link from "next/link";
import { useState } from "react";
import { AuthPage, SUBMIT } from "../_components/auth-page";

function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { error: requestError } = await authClient.requestPasswordReset({
      email,
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    // The answer is the same whether the address has an account or not; only a refused
    // request (too many tries, offline) is an error.
    if (requestError) {
      setError(requestError.message ?? "The request couldn't be sent");
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <>
        <h1 className="mb-1 text-2xl font-semibold text-(--text)">Check your email</h1>
        <p className="text-sm text-(--text-secondary)">
          If an account with a password uses {email}, a link to choose a new one is on its way. It
          works for 30 minutes, once. An account that signs in with Google gets no email: use
          Continue with Google.
        </p>
        <Link href="/login" className="text-sm underline">
          Back to sign in
        </Link>
      </>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <h1 className="mb-1 text-2xl font-semibold text-(--text)">Forgot your password?</h1>
      <p className="text-sm text-(--text-secondary)">We'll email you a link to choose a new one.</p>
      {error && <p className="text-sm text-(--red-500)">{error}</p>}
      <TextInput
        type="email"
        placeholder="Email"
        value={email}
        onChange={setEmail}
        autoComplete="email"
        required
      />
      <button type="submit" disabled={loading} className={SUBMIT}>
        {loading ? "Sending…" : "Send the link"}
      </button>
      <Link href="/login" className="text-center text-sm underline">
        Back to sign in
      </Link>
    </form>
  );
}

export default function ForgotPasswordPage() {
  return (
    <AuthPage>
      <ForgotPasswordForm />
    </AuthPage>
  );
}
