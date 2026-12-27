import { redirect } from "next/navigation";

import { auth, isAllowed } from "@/auth";

// EVERY page calls this first, itself: anyone who isn't signed in as the allowed account is sent to the
// sign-in page, and nothing else on the page runs. The shared layout alone is not enough: Next.js runs a page
// alongside its layout, so a page without its own check sends its data out with the redirect (found 27 Dec 2026).
export async function requireUser() {
  const session = await auth();
  if (!session?.user || !isAllowed(session.user.email, true)) redirect("/login");
  return session;
}
