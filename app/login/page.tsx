import { redirect } from "next/navigation";

import { auth, signIn } from "@/auth";

export const dynamic = "force-dynamic";

const MESSAGES: Record<string, string> = {
  AccessDenied: "That Google account isn't allowed to open this site.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if ((await auth())?.user) redirect("/");
  const { error } = await searchParams;
  return (
    <div className="center">
      <div className="card login">
        <h1>Dashboard</h1>
        <p className="muted">Private. Sign in with your Google account to continue.</p>
        {error && <p className="error">{MESSAGES[error] ?? "Sign-in didn't work. Try again."}</p>}
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/" });
          }}
        >
          <button type="submit">Sign in with Google</button>
        </form>
      </div>
    </div>
  );
}
