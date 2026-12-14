import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

import { saveGoogleTokens } from "@/lib/google";

// Only one Google account may sign in: the one in ALLOWED_EMAIL (same rule as the finance app).
export function isAllowed(email: string | null | undefined, verified: unknown) {
  const allowed = (process.env.ALLOWED_EMAIL ?? "").trim().toLowerCase();
  return allowed !== "" && verified === true && (email ?? "").toLowerCase() === allowed;
}

// What the dashboard may do with your Google account. Google asks you once.
export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/calendar.readonly", // see your calendars and birthdays
  "https://www.googleapis.com/auth/calendar.events", // add and move events (gym sessions); can't change calendar sharing
  "https://www.googleapis.com/auth/tasks", // two-way to-dos and reminders
  "https://www.googleapis.com/auth/gmail.readonly", // emails that need you, and emailed-in notes
].join(" ");

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      authorization: {
        params: { scope: GOOGLE_SCOPES, access_type: "offline", prompt: "consent" },
      },
    }),
  ],
  trustHost: true,
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  callbacks: {
    signIn({ profile }) {
      return isAllowed(profile?.email, profile?.email_verified);
    },
    async jwt({ token, account }) {
      // On sign-in, keep the Google keys in the database so the dashboard (and the 7am email,
      // which runs with nobody signed in) can reach Calendar, Tasks and Gmail.
      if (account?.provider === "google" && account.access_token) {
        await saveGoogleTokens({
          access_token: account.access_token,
          refresh_token: account.refresh_token ?? null,
          expires_at: account.expires_at ?? Math.floor(Date.now() / 1000) + 3000,
          scope: account.scope ?? "",
        });
      }
      return token;
    },
    session({ session, token }) {
      // Remember who signed in, so every page can check it's still the allowed account.
      if (session.user) session.user.email = (token.email as string) ?? session.user.email;
      return session;
    },
  },
});
