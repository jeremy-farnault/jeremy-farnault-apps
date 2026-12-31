"use client";

import { authClient, useSession } from "@jf/auth/client";
import { sessionHasPassword } from "@jf/auth/password-actions";
import { newPasswordProblem } from "@jf/auth/password-rules";
import { safeRedirect } from "@jf/auth/redirect";
import { Checkbox, TextInput } from "@jf/ui";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthPage, SUBMIT } from "../../_components/auth-page";

function ChangePasswordForm() {
  const searchParams = useSearchParams();
  // Only one of the apps: the menu sends the page it was opened from.
  const from = safeRedirect(searchParams.get("from"), "/");
  const { data: session, isPending } = useSession();
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (isPending) return;
    if (!session) {
      const back = `/account/password?from=${encodeURIComponent(from)}`;
      window.location.href = `/login?redirect=${encodeURIComponent(back)}`;
      return;
    }
    sessionHasPassword().then(setHasPassword, () => setHasPassword(false));
  }, [isPending, session, from]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = newPasswordProblem(next, confirmation);
    if (problem) {
      setError(problem);
      return;
    }
    setLoading(true);
    setError("");
    const { error: changeError } = await authClient.changePassword({
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: signOutOthers,
    });
    setLoading(false);
    if (changeError) {
      setError(
        changeError.code === "INVALID_PASSWORD"
          ? "Your current password isn't right"
          : (changeError.message ?? "The password couldn't be changed")
      );
      return;
    }
    setDone(true);
  }

  if (hasPassword === null) return null;

  if (!hasPassword) {
    return (
      <>
        <h1 className="mb-1 text-2xl font-semibold text-(--text)">Change password</h1>
        <p className="text-sm text-(--text-secondary)">
          This account signs in with Google, so it has no password to change.
        </p>
        <a href={from} className="text-sm underline">
          Back
        </a>
      </>
    );
  }

  if (done) {
    return (
      <>
        <h1 className="mb-1 text-2xl font-semibold text-(--text)">Password changed</h1>
        <p className="text-sm text-(--text-secondary)">
          {signOutOthers
            ? "Your other devices are signed out: it can take up to 5 minutes in an app already open."
            : "Your other devices stay signed in."}
        </p>
        <a href={from} className={`${SUBMIT} flex items-center justify-center`}>
          Back
        </a>
      </>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <h1 className="mb-1 text-2xl font-semibold text-(--text)">Change password</h1>
      {error && <p className="text-sm text-(--red-500)">{error}</p>}
      <TextInput
        type="password"
        placeholder="Current password"
        value={current}
        onChange={setCurrent}
        autoComplete="current-password"
        required
      />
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
      <Checkbox
        checked={signOutOthers}
        onChange={setSignOutOthers}
        label={<span className="text-sm text-(--text)">Sign out my other devices</span>}
      />
      <button type="submit" disabled={loading} className={SUBMIT}>
        {loading ? "Changing…" : "Change password"}
      </button>
      <p className="text-center text-sm text-(--text-secondary)">
        Forgot it?{" "}
        <Link href="/forgot-password" className="underline">
          Reset it by email
        </Link>
      </p>
    </form>
  );
}

export default function ChangePasswordPage() {
  return (
    <AuthPage>
      <ChangePasswordForm />
    </AuthPage>
  );
}
