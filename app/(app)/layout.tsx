import { FoldCards } from "@/components/FoldCards";
import { JotButton } from "@/components/JotButton";
import { Motion } from "@/components/Motion";
import { BottomNav, SideNav } from "@/components/Nav";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <div className="shell">
      <aside className="side" aria-label="Main">
        <a className="brand" href="/">Dashboard</a>
        <SideNav />
        <div className="foot">Signed in with Google. Only you can open this.</div>
      </aside>
      <main className="main">{children}</main>
      <JotButton />
      <FoldCards />
      <Motion />
      <BottomNav />
    </div>
  );
}
