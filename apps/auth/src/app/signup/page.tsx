"use client";

import { signIn, signUp } from "@jf/auth/client";
import { safeRedirect } from "@jf/auth/redirect";
import { TextInput } from "@jf/ui";
import { apps } from "@jf/ui/config/apps";
import { GoogleLogoIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function SignUpForm() {
  const searchParams = useSearchParams();
  // Only one of the apps: a raw `?redirect=` could run script here or leave the site.
  const redirect = safeRedirect(searchParams.get("redirect"), "") || null;

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const { error: signUpError } = await signUp.email({
      name,
      email,
      password,
      callbackURL: redirect ?? "/",
    });

    if (signUpError) {
      setError(signUpError.message ?? "Sign up failed");
      setLoading(false);
    } else {
      setEmailSent(true);
      setLoading(false);
    }
  }

  const loginHref = redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : "/login";

  async function handleGoogleSignIn() {
    setLoading(true);
    setError("");
    const { error: googleError } = await signIn.social({
      provider: "google",
      callbackURL: redirect ?? "/",
    });
    if (googleError) {
      setError(googleError.message ?? "Google sign-in failed");
      setLoading(false);
    }
  }

  if (emailSent) {
    return (
      <div className="flex w-full max-w-sm flex-col gap-3">
        <h1 className="text-2xl font-semibold text-(--text) mb-1">Check your email</h1>
        <p className="text-sm text-(--text-secondary)">
          We sent a verification link to <strong>{email}</strong>. Click it to activate your
          account.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full max-w-sm flex-col gap-3">
      <h1 className="text-2xl font-semibold text-(--text) mb-1">Create account</h1>
      {error && <p className="text-sm text-(--red-500)">{error}</p>}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={loading}
        className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-control bg-(--surface-200) px-3 text-sm font-medium text-(--text) shadow-sm disabled:opacity-50"
      >
        <GoogleLogoIcon size={18} />
        Continue with Google
      </button>
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-(--border)" />
        <span className="text-xs text-(--text-subtle)">or</span>
        <div className="h-px flex-1 bg-(--border)" />
      </div>
      <TextInput type="text" placeholder="Name" value={name} onChange={setName} required />
      <TextInput type="email" placeholder="Email" value={email} onChange={setEmail} required />
      <TextInput
        type="password"
        placeholder="Password"
        value={password}
        onChange={setPassword}
        required
      />
      <button
        type="submit"
        disabled={loading}
        className="h-11 w-full rounded-control bg-(--magenta-400) px-3 text-sm font-medium text-(--text-on-strong-hue) disabled:opacity-50"
      >
        {loading ? "Creating account…" : "Create account"}
      </button>
      <p className="text-center text-sm text-(--text-secondary)">
        Already have an account?{" "}
        <Link href={loginHref} className="underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export default function SignUpPage() {
  return (
    <main className="flex min-h-screen w-full max-w-[1024px] flex-col items-center px-4">
      <header className="sticky top-0 z-40 flex h-14 w-full items-center pt-3">
        <div className="flex items-center gap-3">
          {apps
            .filter((app) => ["noter", "journaler"].includes(app.id))
            .map((app) => (
              <a key={app.id} href={app.href} aria-label={app.name}>
                <app.icon
                  size={24}
                  style={{ color: app.accentColor ? `var(${app.accentColor})` : undefined }}
                />
              </a>
            ))}
          <span className="text-l font-semibold text-(--text)">Outils</span>
        </div>
      </header>
      <div className="flex flex-1 w-full items-center justify-center py-16">
        <Suspense>
          <SignUpForm />
        </Suspense>
      </div>
    </main>
  );
}
