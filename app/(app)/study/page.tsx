import { requireUser } from "@/lib/session";

export default async function Study() {
  await requireUser();
  return (
    <>
      <header className="page-head"><h1>Study tracker</h1></header>
      <section className="card">
        <p>Coming soon. Tell me what you’re studying and how you’d like to track it (hours, topics, exams, past papers) and I’ll build it here.</p>
      </section>
    </>
  );
}
