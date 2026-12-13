import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

import { saveGoogleTokens } from "@/lib/google";

// Only one Google account may sign in: the one in ALLOWED_EMAIL (same rule as the finance app).
function isAllowed(email: string | null | undefined, verified: unknown) {
  const allowed = (process.env.ALLOWED_EMAIL ?? "").trim().toLowerCase();
  return allowed !== "" && verified === true && (email ?? "").toLowerCase() === allowed;
}

// What the dashboard may do with your Google account. Google asks you once.
export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/calendar", // read and add events (gym sessions, birthdays)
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
  },
});
