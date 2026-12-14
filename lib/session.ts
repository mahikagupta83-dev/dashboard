import { redirect } from "next/navigation";

import { auth, isAllowed } from "@/auth";

// Every page calls this first: anyone who isn't signed in as the allowed account is sent to
// the sign-in page, and nothing else on the page runs. (No middleware, same as the finance app.)
export async function requireUser() {
  const session = await auth();
  if (!session?.user || !isAllowed(session.user.email, true)) redirect("/login");
  return session;
}
