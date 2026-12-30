import { NotReady } from "@/components/NotReady";
import { countedText, PredictedAndActual, WeekTotals } from "@/components/WeekEnergy";
import { WeekBars } from "@/components/WeekBars";
import { hasDatabase } from "@/lib/db";
import { weeksOfEnergy } from "@/lib/data";
import { addDays, niceDate, todayISO, WD, weekStart } from "@/lib/dates";
import { KCAL_PER_KG, kgChange, weightLink } from "@/lib/fitness";
import { requireUser } from "@/lib/session";
import { saveBodyFacts } from "../../actions";

const n = (v: number) => Math.round(v).toLocaleString("en-GB");
const short = (d: string) => niceDate(d, { day: "numeric", month: "short" });
const STATUS = { counted: "", today: "Today, not counted yet", future: "", empty: "No food logged, not counted", part: "Only part logged, not counted" } as const;

export default async function CalorieWeek({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const { w: asked = "" } = await searchParams;
  const today = todayISO();
  const latest = weekStart(today);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) && asked >= "2020-01-01" && asked <= today;
  // On a Monday nothing in the new week is finished yet, so it opens on the week just gone.
  const start = weekStart(valid ? asked : addDays(today, -1));
  const { weeks, facts } = await weeksOfEnergy(start, 6);
  const w = weeks[0];
  const past = weeks.filter((x) => x.counted > 0 || x.actualKg != null);
  const noWeight = w.days.every((d) => d.burnt == null);
  const noMoving = w.days.some((d) => d.status === "counted" && d.moved == null && d.fix?.total == null);
  return (
    <>
      <header className="page-head">
        <h1>Your calorie week</h1>
        <p className="sub">{short(start)} to {short(addDays(start, 6))}{start === latest ? ", this week" : ""}</p>
      </header>
      <nav className="row" aria-label="Choose a week">
        <a className="btn ghost" href={`/fitness/week?w=${addDays(start, -7)}`}>Week before</a>
        {start < latest && <a className="btn ghost" href={`/fitness/week?w=${addDays(start, 7)}`}>Week after</a>}
      </nav>

      <section className="card">
        <div className="card-head"><span className="label">Burnt and eaten</span></div>
        {noWeight ? (
          <p>Log your weight once on the <a href="/fitness#weight">Fitness page</a>. It’s needed to work out what you burn.</p>
        ) : (
          <>
            <WeekTotals w={w} />
            <p className="small muted">{countedText(w)}</p>
            <WeekBars key={w.start} w={w} />
            {noMoving && <p className="small muted">Apple Health didn’t send calories burnt moving for some days, so the real burn and deficit are probably higher.</p>}
            <details>
              <summary>Day by day</summary>
              <div className="scroll-x">
                <table className="t">
                  <thead><tr><th scope="col">Day</th><th scope="col">Burnt</th><th scope="col">Eaten</th><th scope="col">Difference</th></tr></thead>
                  <tbody>
                    {w.days.filter((d) => d.status !== "future").map((d) => (
                      <tr key={d.day}>
                        <th scope="row">{WD[w.days.indexOf(d)]} {short(d.day)}</th>
                        <td>{d.burnt == null ? "–" : n(d.burnt)}</td>
                        <td>{d.eaten ? n(d.eaten) : "–"}</td>
                        <td>{d.deficit == null ? <span className="muted">{STATUS[d.status]}</span> : d.deficit < 0 ? `${n(-d.deficit)} over` : `${n(d.deficit)} under`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </section>

      <section className="card">
        <div className="card-head"><span className="label">What it means for your weight</span></div>
        <PredictedAndActual w={w} />
        <p>{weightLink(w)}</p>
        <p className="small muted">About {n(KCAL_PER_KG)} kcal makes 1 kg, as a rule of thumb. The scales use the average of your weigh-ins each week, because one day can swing by a kilo.</p>
      </section>

      {past.length > 1 && (
        <section className="card">
          <div className="card-head"><span className="label">Week by week</span></div>
          <div className="scroll-x">
            <table className="t">
              <thead><tr><th scope="col">Week from</th><th scope="col">Deficit</th><th scope="col">Should mean</th><th scope="col">Scales</th></tr></thead>
              <tbody>
                {past.map((x) => (
                  <tr key={x.start}>
                    <th scope="row"><a href={`/fitness/week?w=${x.start}`}>{short(x.start)}</a><div className="small muted" style={{ fontWeight: 400 }}>{x.counted} of 7 days</div></th>
                    <td>{x.counted === 0 ? "–" : x.deficit < 0 ? `${n(-x.deficit)} over` : n(x.deficit)}</td>
                    <td>{x.expectedKg == null ? "–" : kgChange(x.expectedKg)}</td>
                    <td>{x.actualKg == null ? "–" : kgChange(x.actualKg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card" id="burn">
        <div className="card-head"><span className="label">How “burnt” is worked out</span></div>
        <p>What your body burns just by being alive, plus the calories Apple Health says you burnt moving. If you type in a day’s total from the Fitness app, that is used instead.</p>
        <p className="small muted">{facts ? "The resting part uses your weight, height and age." : "The resting part is a rough guess from your weight alone. Add your height and year of birth to make it more accurate."}</p>
        <details open={!facts}>
          <summary>{facts ? "Change height or year of birth" : "Add height and year of birth"}</summary>
          <form action={saveBodyFacts} className="facts">
            <label className="field">Height (cm)<input name="height" type="number" inputMode="decimal" min="120" max="230" step="any" required defaultValue={facts?.heightCm} /></label>
            <label className="field">Year of birth<input name="born" type="number" inputMode="numeric" min={Number(today.slice(0, 4)) - 110} max={Number(today.slice(0, 4)) - 14} required defaultValue={facts?.birthYear} /></label>
            <label className="field">Formula<select name="formula" defaultValue={facts?.formula ?? "female"}><option value="female">Women’s</option><option value="male">Men’s</option></select></label>
            <button type="submit">Save</button>
          </form>
        </details>
      </section>
    </>
  );
}
