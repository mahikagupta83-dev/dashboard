// Runs from Apple Watch (or logged by hand): joining back-to-back recordings, pace, speed and advice.
// Pure functions with no database code, so they can be tested.

export type Run = { start: string; day: string; type: string; seconds: number | null; km: number | null; kcal: number | null; hr: number | null; parts?: number };

export const isRun = (type: string) => /run|jog/i.test(type);

/** Recordings of the same kind that start within `gapMin` minutes of the last one ending are one session
 *  (e.g. a run stopped and restarted on the watch). Times, distance and calories add up; heart rate is
 *  averaged by time. Input in any order; output newest first. */
export function joinBackToBack(list: Run[], gapMin = 5): Run[] {
  const sorted = [...list].sort((a, b) => a.start.localeCompare(b.start));
  const out: Run[] = [];
  for (const w of sorted) {
    const prev = out[out.length - 1];
    const prevEnd = prev && prev.seconds != null ? Date.parse(prev.start) + prev.seconds * 1000 : null;
    const sameKind = prev && (prev.type === w.type || (isRun(prev.type) && isRun(w.type)));
    if (prev && sameKind && prevEnd != null && Date.parse(w.start) - prevEnd <= gapMin * 60_000) {
      const s1 = prev.seconds ?? 0, s2 = w.seconds ?? 0;
      const add = (a: number | null, b: number | null) => (a == null && b == null ? null : (a ?? 0) + (b ?? 0));
      out[out.length - 1] = {
        ...prev,
        seconds: s1 + s2,
        km: add(prev.km, w.km) == null ? null : Math.round(add(prev.km, w.km)! * 100) / 100,
        kcal: add(prev.kcal, w.kcal),
        hr: prev.hr && w.hr && s1 + s2 ? Math.round((prev.hr * s1 + w.hr * s2) / (s1 + s2)) : prev.hr ?? w.hr,
        parts: (prev.parts ?? 1) + 1,
      };
    } else out.push({ ...w, parts: 1 });
  }
  return out.reverse();
}

/** Seconds per km, or null. */
export const paceSec = (r: Pick<Run, "seconds" | "km">) => (r.seconds && r.km && r.km > 0.2 ? r.seconds / r.km : null);
export const fmtPace = (s: number | null) => (s == null ? "–" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")} /km`);
export const kmh = (r: Pick<Run, "seconds" | "km">) => (r.seconds && r.km ? Math.round((r.km / (r.seconds / 3600)) * 10) / 10 : null);
export const fmtTime = (s: number | null) => (s == null ? "–" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);

/** Plain-words advice from recent runs (newest first). Heart rate is the guide to effort: the plan
 *  asks for easy, conversational runs for the first weeks, then a quicker 5k. */
export function runAdvice(runs: Run[], weeksIntoPlan: number): string[] {
  const timed = runs.filter((r) => paceSec(r) != null);
  if (!timed.length) return ["Once a run with distance comes through, you’ll see your pace and advice here."];
  const tips: string[] = [];
  const last = timed[0];
  const easyPhase = weeksIntoPlan < 4;
  if (last.hr && last.hr >= 170) {
    tips.push(easyPhase
      ? `Your last run averaged ${last.hr} bpm, which is hard work. For the first few weeks the plan wants easy runs: slow down until you can talk in full sentences, even if that means walking bits.`
      : `Your last run averaged ${last.hr} bpm. That’s a hard effort: keep one run a week like that and make the other easy.`);
  } else if (last.hr && last.hr < 150) {
    tips.push(easyPhase ? "Nice and easy, exactly right for now." : "That felt comfortable. You’re ready to push the pace on your next 5k.");
  }
  if (timed.length >= 3) {
    const recent = timed.slice(0, 3).map((r) => paceSec(r)!);
    const older = timed.slice(3, 6).map((r) => paceSec(r)!);
    if (older.length) {
      const diff = older.reduce((a, b) => a + b, 0) / older.length - recent.reduce((a, b) => a + b, 0) / recent.length;
      if (diff > 5) tips.push(`You’re about ${Math.round(diff)} seconds per km quicker than your earlier runs. That’s real progress.`);
      else if (diff < -5) tips.push("Your pace has dropped a little lately. Check sleep and food before pushing harder.");
      else tips.push("Your pace is steady. To get faster, add a few 1-minute quicker bursts to one run a week.");
    }
  }
  if (last.km && last.km < 5 && !easyPhase) tips.push("Build up to a full 5k without stopping before you chase speed.");
  return tips.length ? tips : ["Keep going: a few more runs and you’ll see your trend here."];
}

/** "Last time" and "Aim for" for the cardio items in the gym plan (weights advice makes no sense there). */
export function cardioRow(name: string, lastRun: Run | null, weeksIntoPlan: number, dayTitle = ""): { last: string; aim: string } | null {
  if (/^run$/i.test(name) || /run|5k/i.test(name)) {
    const p = lastRun ? paceSec(lastRun) : null;
    const last = lastRun ? [lastRun.km ? `${lastRun.km} km` : "", fmtTime(lastRun.seconds), p ? fmtPace(p) : ""].filter(Boolean).join(" · ") : "No run yet";
    const target = /5k/i.test(dayTitle) ? "5 km" : "25-30 min";
    if (!p) return { last, aim: `${target} at an easy, chatty pace` };
    if (weeksIntoPlan < 4) return { last, aim: `${target} easy: around ${fmtPace(p + 15)}, slow enough to talk` };
    return { last, aim: `${target}, a little quicker: try ${fmtPace(Math.max(p - 10, 240))}` };
  }
  if (/stairmaster/i.test(name)) {
    return { last: "–", aim: /interval/i.test(dayTitle) ? "5 min easy, 8 × (1 min hard, 2 min easy), cool down" : "30 min steady, or a brisk walk" };
  }
  if (/spin/i.test(name)) return { last: "–", aim: "One off-peak Ride class if there’s a slot" };
  if (/core circuit/i.test(name)) return { last: "–", aim: "10 min: 3 rounds, steady and controlled" };
  return null;
}

/** Cardio is logged as distance and time, never kg and reps. "Seated cable row" is not cardio; "Rowing machine" is. */
export function isCardio(name: string, muscle?: string | null): boolean {
  if (muscle === "Cardio") return true;
  return /\b(run|running|jog|stairmaster|stair ?climber|spin|cycle|cycling|bike|walk|swim|elliptical|cross ?trainer|rowing machine|treadmill|cardio)\b/i.test(name)
    || /\b\d+ ?k\b/i.test(name);
}

/** Which watch workouts belong to a planned cardio exercise (Run ↔ "Indoor Run", Stairmaster ↔ "Stair Climbing", Spin ↔ "Indoor Cycle"). */
export function matchesCardio(exercise: string, workoutType: string): boolean {
  const e = exercise.toLowerCase(), w = workoutType.toLowerCase();
  if (/run|jog|\dk\b/.test(e)) return /run|jog/.test(w);
  if (/stair/.test(e)) return /stair/.test(w);
  if (/spin|cycl|bike/.test(e)) return /cycl|bike|spin/.test(w);
  if (/walk/.test(e)) return /walk/.test(w);
  if (/swim/.test(e)) return /swim/.test(w);
  if (/row/.test(e)) return /row/.test(w);
  if (/ellip|cross/.test(e)) return /ellip|cross/.test(w);
  return e === w;
}

/** "38:04", "38", "1:02:30" → seconds. */
export function parseDuration(v: string): number | null {
  const parts = v.trim().split(":").map((x) => Number(x));
  if (!parts.length || parts.some((x) => !Number.isFinite(x) || x < 0)) return null;
  const s = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0] * 60;
  return s > 0 && s <= 86400 ? Math.round(s) : null;
}
