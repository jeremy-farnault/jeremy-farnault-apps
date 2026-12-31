import "server-only";
import { db } from "@jf/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import { sendEmail } from "./email";
import { trustedOriginPatterns } from "./origins";
import { RESET_LINK_SECONDS, sendPasswordReset } from "./password";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
  }),
  user: {
    // On the session so the access gate needs no extra query. `input: false`: a user can't set
    // either at sign-up or through updateUser; the role changes in the database only.
    additionalFields: {
      role: { type: "string", required: true, defaultValue: "basic", input: false },
      accessRequestedAt: { type: "date", required: false, input: false },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    // Forgot password: a link by email, only to accounts with a password (sendPasswordReset),
    // single use, 30 minutes. A reset signs out every device: whoever had the old password
    // loses the account.
    sendResetPassword: ({ user, url }) => sendPasswordReset({ user, url }),
    resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
    revokeSessionsOnPasswordReset: true,
    sendVerificationEmail: async ({ user, url }: { user: { email: string }; url: string }) => {
      await sendEmail({
        to: user.email,
        subject: "Verify your email",
        html: `<p>Click <a href="${url}">here</a> to verify your email address.</p>`,
      });
    },
  },
  rateLimit: {
    window: 60,
    max: 10,
    customRules: {
      "/sign-up/email": { window: 3600, max: 5 },
      "/request-password-reset": { window: 3600, max: 5 },
      "/change-password": { window: 3600, max: 10 },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refresh if older than 1 day
    // A signed copy of the session in a cookie (better-auth.session_data, shared across the
    // subdomains like the session cookie), so getSession() skips the database for 5 minutes.
    // The price: a role change, an access approval or a sign-out on another device can take up
    // to 5 minutes to reach the other apps.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  advanced: {
    crossSubDomainCookies: {
      enabled: true,
      // Set to your root domain so the session cookie is shared across all subdomains.
      // Example: if auth is auth.example.com and notes is notes.example.com, set ".example.com"
      ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
    },
  },
  // Google sign-in only when it's configured, so a missing key fails loudly at sign-in instead
  // of registering a provider with undefined credentials.
  ...(googleClientId && googleClientSecret
    ? {
        socialProviders: { google: { clientId: googleClientId, clientSecret: googleClientSecret } },
      }
    : {}),
  // Better Auth checks sign-in callback URLs and cross-app POSTs (sign-out) against these.
  trustedOrigins: trustedOriginPatterns(),
});

export type Session = typeof auth.$Infer.Session;
export type User = typeof auth.$Infer.Session.user;
