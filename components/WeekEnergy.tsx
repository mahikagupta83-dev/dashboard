import { niceDate, WD } from "@/lib/dates";
import { kgChange, type WeekEnergy } from "@/lib/fitness";

const n = (v: number) => Math.round(v).toLocaleString("en-GB");

/** The week's key numbers: burnt, eaten, deficit (or surplus), and what that should do to your weight. */
export function WeekTotals({ w }: { w: WeekEnergy }) {
  const over = w.deficit < 0;
  return (
    <div className="energy" style={{ margin: 0 }}>
      <div><span className="label">Burnt</span><b>{n(w.burnt)}</b><span className="small muted">kcal</span></div>
      <div><span className="label">Eaten</span><b>{n(w.eaten)}</b><span className="small muted">kcal</span></div>
      <div className="key"><span className="label">{over ? "Surplus" : "Deficit"}</span><b>{n(Math.abs(w.deficit))}</b><span className="small muted">kcal {over ? "over" : "under"}</span></div>
      <div><span className="label">Should mean</span><b>{w.expectedKg == null ? "–" : Math.abs(w.expectedKg).toFixed(1)}</b><span className="small muted">{w.expectedKg == null ? "kg" : w.expectedKg === 0 ? "kg, about the same" : `kg ${w.expectedKg < 0 ? "lighter" : "heavier"}`}</span></div>
    </div>
  );
}

/** Which days the totals cover, so a missed day is never mistaken for a big deficit. */
export function countedText(w: WeekEnergy): string {
  return `From ${w.counted} finished ${w.counted === 1 ? "day" : "days"} with food logged${w.finished ? "" : " so far"}.`;
}

const NOTE = { counted: "", today: "so far", future: "", empty: "no food", part: "part logged" } as const;

/** Burnt and eaten side by side for each day. Days left out of the totals are drawn faint. */
export function WeekBars({ w }: { w: WeekEnergy }) {
  const max = Math.max(1, ...w.days.flatMap((d) => [d.burnt ?? 0, d.eaten]));
  return (
    <figure className="wbars">
      <figcaption className="small"><span><i className="burnt" />Burnt</span><span><i className="eaten" />Eaten</span><span className="muted">− under, + over</span></figcaption>
      <ol>
        {w.days.map((d, i) => (
          <li key={d.day} className={d.status === "counted" ? "" : "faint"}
            title={d.status === "future" ? undefined : `${niceDate(d.day, { weekday: "long", day: "numeric", month: "short" })}: ${d.burnt == null ? "burn not known" : `${n(d.burnt)} burnt`}, ${n(d.eaten)} eaten${NOTE[d.status] ? ` (${NOTE[d.status]})` : ""}`}>
            <span className="cols" aria-hidden="true">
              <i className="burnt" style={{ height: `${((d.burnt ?? 0) / max) * 100}%` }} />
              <i className="eaten" style={{ height: `${(d.eaten / max) * 100}%` }} />
            </span>
            <b>{WD[i]}</b>
            <span className="small muted">{d.deficit != null ? `${d.deficit < 0 ? "+" : "−"}${n(Math.abs(d.deficit))}` : NOTE[d.status]}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

/** What the calories predicted next to what the scales did. */
export function PredictedAndActual({ w }: { w: WeekEnergy }) {
  return (
    <div className="versus">
      <div><span className="small muted">Your calories say</span><b className="serif">{w.expectedKg == null ? "Not enough logged" : kgChange(w.expectedKg)}</b></div>
      <div>
        <span className="small muted">The scales say</span><b className="serif">{w.actualKg == null ? "Not enough weigh-ins" : kgChange(w.actualKg)}</b>
        {w.actualKg != null && <span className="small muted">Average {w.avgKg} kg, was {w.prevKg} kg the week before</span>}
      </div>
    </div>
  );
}
