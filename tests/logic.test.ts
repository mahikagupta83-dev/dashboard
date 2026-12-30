import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

import { BUILD_OWN, moveExercise, startAndBest, e1rm, editExerciseList, isPersonalBest, MAX_EXERCISES, nextTarget, parseMachineGuess, progressByDay, QUICK_SESSIONS, rollingAverage, setsPerMuscle, STARTER_EXERCISES, workoutChoices, PLAN_UPDATE, kgChange, dayFix, restingBurn, weekEnergy, weightLink } from "../lib/fitness.ts";
import { addDays, londonHour, quarterOf, weekStart, weekday } from "../lib/dates.ts";
import { lastDayOfMonth, nudges } from "../lib/nudges.ts";
import { moveInList } from "../lib/order.ts";
import { bearerOk } from "../lib/keys.ts";
import { balance, endOf, focusArea, habitScore, medals, readEvent, sleepText, typedSleep } from "../lib/planner.ts";
import { alreadyOpen, findCopies } from "../lib/taskcopies.ts";
import { calorieBox, calorieHeadline } from "../lib/calorie-email.ts";
import { energyBudget, forGrams, parseEstimate, parseProduct, parseSearch, shorterQueries } from "../lib/food.ts";
import { fromAutoExport, parseWorkouts } from "../lib/healthsync.ts";
import { cardioRow, fmtPace, isCardio, joinBackToBack, kmh, matchesCardio, paceSec, parseDuration, runAdvice } from "../lib/runs.ts";

test("estimated one-rep max", () => {
  assert.equal(e1rm(100, 1), 100);
  assert.equal(e1rm(60, 6), 72);
  assert.equal(e1rm(0, 5), 0);
});

test("progress picks the heaviest set per day and spots a new best", () => {
  const pts = progressByDay([
    { day: "2026-12-01", exercise: "Back squat", set_no: 1, kg: 57.5, reps: 6 },
    { day: "2026-12-01", exercise: "Back squat", set_no: 2, kg: 60, reps: 4 },
    { day: "2026-12-08", exercise: "Back squat", set_no: 1, kg: 62.5, reps: 6 },
  ]);
  assert.equal(pts.length, 2);
  assert.equal(pts[0].topKg, 60);
  assert.equal(pts[0].volume, 57.5 * 6 + 60 * 4);
  assert.ok(isPersonalBest(pts[1], pts));
  assert.ok(!isPersonalBest(pts[0], pts));
});

test("progressive overload suggestion", () => {
  assert.equal(nextTarget([{ kg: 60, reps: 6 }, { kg: 60, reps: 6 }], 6)?.kg, 62.5);
  assert.equal(nextTarget([{ kg: 60, reps: 6 }, { kg: 60, reps: 4 }], 6)?.kg, 60);
  assert.equal(nextTarget([], 6), null);
});

test("sets per muscle count the second muscle as half", () => {
  const out = setsPerMuscle(
    [{ exercise: "Back squat" }, { exercise: "Back squat" }, { exercise: "Hip thrust" }],
    [
      { name: "Back squat", muscle: "Quads", secondary: "Glutes" },
      { name: "Hip thrust", muscle: "Glutes", secondary: "Hamstrings" },
    ],
  );
  assert.deepEqual(out, { Quads: 2, Glutes: 2, Hamstrings: 0.5 });
});

test("rolling average", () => {
  const r = rollingAverage([{ day: "a", kg: 64 }, { day: "b", kg: 66 }], 7);
  assert.equal(r[1].avg, 65);
});

test("dates", () => {
  assert.equal(weekStart("2026-12-13"), "2026-12-07"); // Sunday -> Monday
  assert.equal(weekday("2026-12-14"), 0);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(quarterOf("2026-12-13"), 4);
  assert.equal(lastDayOfMonth("2027-02-10"), "2027-02-28");
});

test("nudges: quarter start, stale goal, weigh-in", () => {
  const n = nudges({
    today: "2027-01-03",
    goals: [{ id: 1, title: "Read 24 books", updated: "2026-12-01", lastReview: null }],
    lastWeighIn: null,
  });
  const keys = n.map((x) => x.key);
  assert.ok(keys.includes("quarter"));
  assert.ok(keys.includes("quarterly"));
  assert.ok(keys.includes("goal-1"));
  assert.ok(keys.includes("weigh"));
  const quiet = nudges({ today: "2027-02-10", goals: [], quarterThemeSeen: "2027-Q1" });
  assert.equal(quiet.length, 0);
});

test("nudges: no journal reviews, and the quarterly check opens Goals", () => {
  const n = nudges({ today: "2027-01-31", goals: [], quarterThemeSeen: null });
  const keys = n.map((x) => x.key);
  assert.ok(!keys.includes("weekly") && !keys.includes("monthly"));
  const n2 = nudges({ today: "2027-01-03", goals: [], quarterThemeSeen: null });
  const q2 = n2.find((x) => x.key === "quarterly");
  assert.equal(q2?.href, "/goals");
  assert.ok([...n, ...n2].every((x) => !x.href.startsWith("/journal")));
});

import { isSealed, open, seal } from "../lib/secretbox.ts";
import { paletteCss, PINKS, textOn } from "../lib/theme.ts";

test("Google keys are locked before saving", () => {
  const locked = seal("token-123", "test-secret");
  assert.ok(isSealed(locked));
  assert.ok(!locked.includes("token-123"));
  assert.equal(open(locked, "test-secret"), "token-123");
  assert.equal(open(locked, "wrong-secret"), null);
  assert.equal(open("token-123", "test-secret"), null);
  const tampered = locked.slice(0, -4) + (locked.endsWith("AAAA") ? "BBBB" : "AAAA");
  assert.equal(open(tampered, "test-secret"), null);
});

test("only colour codes reach the page styles", () => {
  const bad = { ...PINKS, accent: "red}</style><script>alert(1)</script>" };
  assert.ok(!paletteCss(bad).includes("script"));
  assert.ok(paletteCss(PINKS).includes("--accent:#A3255F"));
});

test("text on the fill ink stays readable, light or dark", () => {
  assert.equal(textOn("#E2769E", "#0B204F", "#FCEEF1"), "#0B204F"); // rose: deep blue text
  assert.equal(textOn("#1A1A40", "#061B64", "#F8F5ED"), "#F8F5ED"); // a dark board colour: paper text
  assert.match(paletteCss({ ...PINKS, accent: "#1A1A40" }), /--on-accent:#FDEBF2/);
});

import { amount, isoDay, weightKg } from "../lib/healthsync.ts";

test("reads numbers the way iPhone Shortcuts sends them", () => {
  assert.equal(amount("1,650 kcal"), 1650);
  assert.equal(amount("64,2"), 64.2);
  assert.equal(amount(9400), 9400);
  assert.equal(amount(""), null);
  assert.equal(weightKg("64.2 kg"), 64.2);
  assert.equal(weightKg("141.5 lb"), 64.2);
  assert.equal(weightKg("5"), null);
  assert.equal(isoDay("2026-12-13T08:00:00Z", "2026-12-14"), "2026-12-13");
  assert.equal(isoDay("", "2026-12-14"), "2026-12-14");
});

import { guessKind, taggedKind } from "../lib/sorting.ts";

test("emailed-in notes are filed", () => {
  assert.equal(guessKind("Research: protein timing for women\nhttps://example.com/a"), "research");
  assert.equal(guessKind("Note - parking is on level 3"), "note");
  assert.equal(guessKind("Remind me to renew passport"), "reminder");
  assert.equal(guessKind("Interesting article https://example.com/b"), "research");
  assert.equal(guessKind("Call the dentist"), "task");
  assert.equal(guessKind("Parking is on level 3"), "note");
  assert.equal(taggedKind("Research: sleep and recovery")?.rest, "sleep and recovery");
  assert.equal(taggedKind("Readings for Monday"), null);
});

test("the site's colours are readable", () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const p of [PINKS]) {
    assert.ok(contrast(p.ink, p.ground) >= 7, `${p.name} text`);
    assert.ok(contrast(p.muted, p.ground) >= 4.5, `${p.name} muted text`);
    assert.ok(contrast(p.muted, p.card) >= 4.5, `${p.name} muted on cards`);
    assert.ok(contrast(p.ground, p.accent) >= 4.5, `${p.name} text on dark pink`);
    assert.ok(contrast(p.ink, p.pops[2]) >= 7, `${p.name} text on lilac`);
    assert.ok(contrast(p.ink, p.pops[1]) >= 7, `${p.name} text on rose`);
    assert.ok(contrast(p.ground, p.ink) >= 7, `${p.name} paper text on solid ink`);
    assert.ok(contrast(p.ink, p.soft) >= 4.5, `${p.name} text on the light screen`);
    assert.ok(contrast(p.muted, p.soft) >= 4.5, `${p.name} muted text on the light screen`);
  }
});

test("Substack: notes go to Substack ideas", () => {
  assert.equal(guessKind("Substack: why I lift heavy"), "substack");
  assert.equal(guessKind("Post idea - quarterly colour"), "substack");
  assert.equal(guessKind("Substance over style, always"), "note");
});

test("to-dos: repeated copies are found and one of each is kept", () => {
  const t = (id: string, title: string, extra: Partial<{ list: string; due: string; done: boolean }> = {}) =>
    ({ id, list: "a", title, done: false, ...extra });
  const tasks = [t("1", "Call the bank"), t("2", "call the bank "), t("3", "Call the bank.", { due: "2026-12-20" }),
    t("4", "Buy milk"), t("5", "Buy milk", { done: true }), t("6", "Call the bank", { list: "b" })];
  const found = findCopies(tasks);
  assert.equal(found.length, 1);
  assert.equal(found[0].keep.id, "3");
  assert.deepEqual(found[0].copies.map((c) => c.id), ["1", "2"]);
  assert.equal(alreadyOpen(tasks, "  CALL the bank"), true);
  assert.equal(alreadyOpen([t("5", "Buy milk", { done: true })], "Buy milk"), false);
});

test("food search: products are read, repeats and unusable ones dropped", () => {
  const yog = { code: "1", product_name: "Greek Style Yogurt", brands: "Tesco, Tesco Finest", serving_quantity: "150", nutriments: { "energy-kcal_100g": 99, proteins_100g: 3.7 } };
  const f = parseProduct(yog)!;
  assert.deepEqual(f, { code: "1", name: "Greek Style Yogurt", brand: "Tesco", kcal100: 99, protein100: 3.7, servingG: 150 });
  assert.equal(parseProduct({ product_name: "Oats", nutriments: { "energy-kj_100g": 1569 } })!.kcal100, 375);
  assert.equal(parseProduct({ product_name: "", nutriments: { "energy-kcal_100g": 50 } }), null);
  assert.equal(parseProduct({ product_name: "Mystery", nutriments: {} }), null);
  assert.equal(parseSearch({ products: [yog, { ...yog, code: "2" }, { product_name: "x" }] }).length, 1);
  assert.deepEqual(forGrams({ kcal100: 99, protein100: 3.7 }, 150), { kcal: 149, protein: 5.6 });
  assert.deepEqual(forGrams({ kcal100: 250, protein100: null }, 40), { kcal: 100, protein: null });
  assert.equal(parseProduct({ product_name: "Greek Yogurt", brands: ["xx:Tesco"], nutriments: { "energy-kcal_100g": 132 } })!.brand, "Tesco");
  assert.deepEqual(shorterQueries("caffe nero gingerbread cappuccino"), ["caffe nero gingerbread cappuccino", "caffe nero gingerbread", "caffe nero"]);
});

test("health sync: watch workouts are read safely", () => {
  const w = parseWorkouts([
    { type: "Traditional Strength Training", start: "2026-12-16T07:30:00Z", minutes: "52 min", kcal: "310 kcal" },
    { type: "Walking", start: "2026-12-15T18:00:00+00:00", duration: 1800, calories: 120 },
    { type: "Bad date", start: "sometime yesterday" },
    "nonsense",
  ]);
  assert.equal(w.length, 2);
  assert.deepEqual(w[0], { type: "Traditional Strength Training", start: "2026-12-16T07:30:00.000Z", day: "2026-12-16", minutes: 52, seconds: 3120, km: null, hr: null, kcal: 310 });
  assert.equal(w[1].minutes, 30);
  assert.deepEqual(parseWorkouts("not a list"), []);
});

test("food: Claude's estimates are read as per-100 g foods", () => {
  const f = parseEstimate('Here you go: [{"name":"Gingerbread cappuccino, almond, large","brand":"Caffè Nero","grams":400,"kcal":190,"protein":3}]');
  assert.deepEqual(f[0], { code: "claude-0", name: "Gingerbread cappuccino, almond, large", brand: "Caffè Nero", kcal100: 48, protein100: 0.8, servingG: 400 });
  assert.deepEqual(parseEstimate("no idea"), []);
  assert.deepEqual(parseEstimate('[{"name":"x","grams":0,"kcal":10}]'), []);
});

test("calories: the goal grows with what you burn, and food sent to Health isn't counted twice", () => {
  const read = "2026-12-16T12:00:00.000Z";
  const b = energyBudget({
    healthEaten: 900, healthReadAt: read, active: 400,
    foods: [
      { kcal: 190, protein: 3, sentToHealthAt: null },                          // only on the site: counts
      { kcal: 300, protein: 20, sentToHealthAt: "2026-12-16T11:00:00.000Z" },  // already inside Health's 900
      { kcal: 100, protein: 5, sentToHealthAt: "2026-12-16T12:00:01.000Z" },   // sent after Health was read: counts
    ],
  });
  assert.deepEqual(b, { eaten: 1190, siteEaten: 290, siteProtein: 8, healthEaten: 900, burnt: 400, goal: 1900, left: 710, net: 790 });
  assert.equal(energyBudget({ healthEaten: null, healthReadAt: null, foods: [], active: null }).goal, 1500);
});

test("evening email: London hour follows summer time", () => {
  assert.equal(londonHour(new Date("2026-12-16T21:05:00Z")), 21); // winter: London = UTC
  assert.equal(londonHour(new Date("2026-07-16T20:05:00Z")), 21); // summer: London = UTC+1
});

test("runs: a run stopped and restarted on the watch counts as one, with pace and speed", () => {
  const two = [
    { start: "2026-12-16T20:58:00Z", day: "2026-12-16", type: "Indoor Run", seconds: 22 * 60 + 33, km: 3.2, kcal: 180, hr: 183 },
    { start: "2026-12-16T20:41:00Z", day: "2026-12-16", type: "Indoor Run", seconds: 15 * 60 + 31, km: 2.04, kcal: 122, hr: 178 },
    { start: "2026-12-15T07:00:00Z", day: "2026-12-15", type: "Outdoor Run", seconds: 1800, km: 4, kcal: 250, hr: 160 },
  ];
  const joined = joinBackToBack(two);
  assert.equal(joined.length, 2);
  const r = joined[0];
  assert.equal(r.parts, 2);
  assert.equal(r.km, 5.24);
  assert.equal(r.seconds, 38 * 60 + 4);
  assert.equal(r.kcal, 302);
  assert.equal(r.hr, 181);
  assert.equal(fmtPace(paceSec(r)), "7:16 /km");
  assert.equal(kmh(r), 8.3);
  assert.match(runAdvice(joined, 0)[0], /easy/);
});

test("health sync: run distance in km, metres or miles", () => {
  const [a, b, c] = parseWorkouts([
    { type: "Indoor Run", start: "2026-12-16T20:41:00Z", minutes: 15.5, km: "2.04 km", hr: "178 bpm" },
    { type: "Run", start: "2026-12-16T21:41:00Z", minutes: 10, distance: "1500 m" },
    { type: "Run", start: "2026-12-16T22:41:00Z", minutes: 10, distance: "1 mi" },
  ]);
  assert.equal(a.km, 2.04); assert.equal(a.hr, 178); assert.equal(a.seconds, 930);
  assert.equal(b.km, 1.5);
  assert.equal(c.km, 1.61);
});

test("gym plan: runs and cardio get run advice, not weights advice", () => {
  const run = { start: "2026-12-16T20:41:00Z", day: "2026-12-16", type: "Indoor Run", seconds: 2284, km: 5.24, kcal: 302, hr: 181 };
  const r = cardioRow("Run", run, 0, "Indoor 5k")!;
  assert.equal(r.last, "5.24 km · 38:04 · 7:16 /km");
  assert.match(r.aim, /^5 km easy: around 7:31 \/km/);
  assert.match(cardioRow("Run", null, 0, "Push")!.aim, /25-30 min/);
  assert.match(cardioRow("Stairmaster", null, 0, "Stairmaster intervals")!.aim, /8 ×/);
  assert.equal(cardioRow("Leg press", null, 0), null);
});

test("cardio is told apart from lifting", () => {
  assert.ok(isCardio("Run") && isCardio("Stairmaster") && isCardio("Spin") && isCardio("Indoor 5k") && isCardio("Rowing machine"));
  assert.ok(!isCardio("Seated cable row") && !isCardio("Back squat") && !isCardio("Core circuit", "Core"));
  assert.ok(isCardio("Anything", "Cardio"));
  assert.ok(matchesCardio("Run", "Indoor Run") && matchesCardio("Stairmaster", "Stair Climbing") && matchesCardio("Spin", "Indoor Cycle"));
  assert.ok(!matchesCardio("Run", "Traditional Strength Training"));
  assert.equal(parseDuration("38:04"), 2284);
  assert.equal(parseDuration("30"), 1800);
  assert.equal(parseDuration("1:02:30"), 3750);
  assert.equal(parseDuration("abc"), null);
});

test("workouts: Shortcuts-style dates and durations", () => {
  const [w] = parseWorkouts([{ type: "Indoor Run", start: "16 Dec 2026 at 20:41", end: "16 Dec 2026 at 20:57", distance: "2.04 km" }]);
  assert.equal(w.day, "2026-12-16");
  assert.equal(w.minutes, 16);
  assert.equal(w.km, 2.04);
  const [x] = parseWorkouts([{ type: "Run", start: "2026-12-16T20:58:00Z", duration: "0:22:33" }]);
  assert.equal(x.seconds, 1353);
  assert.equal(parseWorkouts([{ type: "Run", start: "not a date" }]).length, 0);
});

test("workouts: Health Auto Export's format is understood", () => {
  const w = parseWorkouts(fromAutoExport({ data: { workouts: [
    { name: "Indoor Run", start: "2026-12-16 20:41:00 +0000", end: "2026-12-16 20:56:31 +0000", duration: 931,
      distance: { qty: 2.04, units: "km" }, activeEnergyBurned: { qty: 122, units: "kcal" }, avgHeartRate: { qty: 178, units: "count/min" } },
    { name: "Outdoor Run", start: "2026-12-17 07:00:00 +0000", duration: 1800, distance: { qty: 3.1, units: "mi" } },
  ] } }));
  assert.equal(w.length, 2);
  assert.deepEqual([w[0].type, w[0].day, w[0].seconds, w[0].km, w[0].kcal, w[0].hr], ["Indoor Run", "2026-12-16", 931, 2.04, 122, 178]);
  assert.equal(w[1].km, 4.99);
  assert.deepEqual(fromAutoExport({ weight: 63 }), []);
});

test("reordering: up and down swap with the neighbour, ends stay put", () => {
  assert.deepEqual(moveInList([1, 2, 3], 2, "up"), [2, 1, 3]);
  assert.deepEqual(moveInList([1, 2, 3], 2, "down"), [1, 3, 2]);
  assert.deepEqual(moveInList([1, 2, 3], 1, "up"), [1, 2, 3]);
  assert.deepEqual(moveInList([1, 2, 3], 3, "down"), [1, 2, 3]);
  assert.deepEqual(moveInList([1, 2, 3], 9, "up"), [1, 2, 3]);
});

test("workout choices: today's plan first, then the rest of the week, quick ones and build-your-own", () => {
  const plan = [
    { weekday: 2, title: "Indoor 5k", focus: "Easy", exercises: ["Run"] },
    { weekday: 3, title: "Pull", focus: "", exercises: ["Lat pulldown"] },
    { weekday: 0, title: "Push", focus: "", exercises: ["Bench press"] },
    { weekday: 6, title: "Pull", focus: "", exercises: ["Seated cable row"] },
  ];
  const c = workoutChoices(plan, 2);
  assert.deepEqual(c.map((x) => x.title), ["Indoor 5k", ...QUICK_SESSIONS.map((q) => q.title), "Pull", "Push", BUILD_OWN]);
  assert.deepEqual(QUICK_SESSIONS.map((q) => q.title), ["Glutes", "Quads", "Back", "Full body", "Cardio"]);
  assert.equal(c[0].kind, "today");
  assert.equal(c.at(-1)!.exercises.length, 0);
  c.find((x) => x.title === "Pull")!.exercises.push("x"); // a copy, so the plan isn't changed by accident
  assert.deepEqual(plan[1].exercises, ["Lat pulldown"]);
  assert.equal(workoutChoices([], 1)[0].title, QUICK_SESSIONS[0].title);
});

test("quick sessions only use exercises that exist", () => {
  const known = new Set([...STARTER_EXERCISES.map((e) => e.name), ...PLAN_UPDATE.exercises.map((e) => e.name)]);
  for (const q of QUICK_SESSIONS) for (const e of q.exercises) assert.ok(known.has(e), e);
});

test("editing a session's exercises: skip, add, no repeats", () => {
  assert.deepEqual(editExerciseList(["A", "B", "A", " ", 5], { remove: "B" }), ["A"]);
  assert.deepEqual(editExerciseList(["A"], { add: "C" }), ["A", "C"]);
  assert.deepEqual(editExerciseList(["A"], { add: "A" }), ["A"]);
  assert.deepEqual(editExerciseList(null, { add: "Run" }), ["Run"]);
});

test("sessions start with at most 5 exercises", () => {
  const plan = [{ weekday: 1, title: "Pull", focus: "", exercises: ["A", "B", "C", "D", "E", "F", "G"] }];
  for (const c of workoutChoices(plan, 1)) assert.ok(c.exercises.length <= MAX_EXERCISES, c.title);
  assert.deepEqual(workoutChoices(plan, 1)[0].exercises, ["A", "B", "C", "D", "E"]);
});

test("machine photo: Claude's guess is matched to exercises you already have", () => {
  const known = [{ name: "Lat pulldown", muscle: "Back" }, { name: "Leg press", muscle: "Quads" }];
  assert.deepEqual(parseMachineGuess('Sure: {"name": "lat pulldown", "muscle": "Back"}', known), { name: "Lat pulldown", muscle: "Back", isNew: false });
  assert.deepEqual(parseMachineGuess('{"name": "pec deck fly", "muscle": "chest"}', known), { name: "Pec deck fly", muscle: "Chest", isNew: true });
  assert.equal(parseMachineGuess('{"name": "unknown"}', known), null);
  assert.equal(parseMachineGuess("no idea", known), null);
  assert.equal(parseMachineGuess(null, known), null);
});

test("gym: starting and best weight come from earlier days", () => {
  const sets = [
    { day: "2026-12-01", exercise: "Hip thrust", set_no: 1, kg: 20, reps: 10 },
    { day: "2026-12-08", exercise: "Hip thrust", set_no: 1, kg: 30, reps: 8 },
    { day: "2026-12-15", exercise: "Hip thrust", set_no: 1, kg: 25, reps: 10 },
    { day: "2026-12-24", exercise: "Hip thrust", set_no: 1, kg: 40, reps: 6 },
  ];
  assert.deepEqual(startAndBest(sets, "2026-12-24"), { start: 20, startDay: "2026-12-01", best: 30, bestDay: "2026-12-08" });
  assert.equal(startAndBest(sets, "2026-12-01"), null);
});

test("gym: exercises move up and down", () => {
  assert.deepEqual(moveExercise(["A", "B", "C"], "C", "up"), ["A", "C", "B"]);
  assert.deepEqual(moveExercise(["A", "B", "C"], "A", "up"), ["A", "B", "C"]);
  assert.deepEqual(moveExercise(["A", "B", "C"], "A", "down"), ["B", "A", "C"]);
  assert.deepEqual(moveExercise(["A"], "Z", "down"), ["A"]);
});

// ------------------------------------------------------------------ Your centre
test("centre: balance leaves out what doesn't apply today", () => {
  const full = { sleep: 8, water: 6, waterGoal: 6, habitsDone: 3, habitsTotal: 3, trained: true };
  assert.equal(balance(full), 100);
  assert.equal(balance({ ...full, trained: false }), 75);
  assert.equal(balance({ ...full, trained: null }), 100);
  assert.equal(balance({ sleep: null, water: 0, waterGoal: 6, habitsDone: 0, habitsTotal: 0, trained: null }), 0);
  assert.equal(balance({ ...full, water: 12 }), 100);
});

test("centre: habit score, focus and medals", () => {
  const week = ["2026-12-21", "2026-12-22", "2026-12-23"];
  assert.deepEqual(habitScore([{ target_per_week: 2, days: week }, { target_per_week: 2, days: ["2026-12-01"] }], week), { done: 2, aim: 4, pct: 50 });
  assert.equal(focusArea({}), null);
  assert.equal(focusArea({ Career: 7, Rest: 3, Study: 5 }), "Rest");
  assert.deepEqual(medals({ sleepNights: 4, waterDays: 1, sessions: 3, habitPct: 79, bestStreak: 0 }).filter((m) => m.got).map((m) => m.name), ["Rested", "Strong"]);
  assert.equal(sleepText(7.25), "7h 15m");
});

test("centre: events typed the way you'd say them", () => {
  const today = "2026-12-27"; // a Sunday
  const r = (t: string, now = "11:00") => { const e = readEvent(t, today, now); return e && [e.title, e.day, e.time, e.minutes, e.repeat.join("")]; };
  assert.deepEqual(r("dentist Tue 4pm"), ["Dentist", "2026-12-29", "16:00", 60, ""]);
  assert.deepEqual(r("pilates every mon wed 8am"), ["Pilates", "2026-12-28", "08:00", 60, "02"]);
  assert.deepEqual(r("Pilates every Mon and Wed at 8am for 45 mins"), ["Pilates", "2026-12-28", "08:00", 45, "02"]);
  assert.deepEqual(r("Mum's birthday 20 Dec"), ["Mum's birthday", "2027-12-20", null, 60, ""]);
  assert.deepEqual(r("team call tomorrow 14:30"), ["Team call", "2026-12-28", "14:30", 60, ""]);
  assert.deepEqual(r("dinner with Priya 3 jan at 7"), ["Dinner with Priya", "2027-01-03", "19:00", 60, ""]);
  assert.deepEqual(r("sun cream shopping friday 3pm"), ["Sun cream shopping", "2027-01-01", "15:00", 60, ""]);
  assert.deepEqual(r("gym sunday 9am"), ["Gym", "2027-01-03", "09:00", 60, ""]);
  assert.deepEqual(r("gym sunday 6pm"), ["Gym", "2026-12-27", "18:00", 60, ""]);
  assert.deepEqual(r("call home 10am"), ["Call home", "2026-12-28", "10:00", 60, ""]);
  assert.equal(r("vitamins every day 9am")?.[4], "0123456");
  assert.equal(r("buy milk"), null);
  assert.equal(r("tue 4pm"), null);
  assert.equal(r("party 31 feb"), null);
  assert.equal(r("party tue 14pm"), null);
  assert.equal(endOf("2026-12-31", "23:30", 60), "2027-01-01T00:30:00");
});

// ------------------------------------------------------------------ the week's calories
test("week: resting burn uses height and age when known", () => {
  assert.equal(restingBurn(60, null, 2026), 1320);
  assert.equal(restingBurn(60, { heightCm: 165, birthYear: 1996, formula: "female" }, 2026), 1320); // 600 + 1031.25 - 150 - 161
  assert.equal(restingBurn(80, { heightCm: 180, birthYear: 1986, formula: "male" }, 2026), 1730);
});

const fullWeek = (eaten: number, moved: number | null) => Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-${14 + i}`, eaten, moved }));

test("week: deficit, and the weight change it should mean against the scales", () => {
  const weights = [{ day: "2026-12-08", kg: 60.4 }, { day: "2026-12-12", kg: 60 }, { day: "2026-12-15", kg: 60 }, { day: "2026-12-19", kg: 59.6 }];
  const w = weekEnergy("2026-12-14", "2026-12-30", fullWeek(1400, 400), weights, null);
  // The 14th uses the last weigh-in before it (60 kg); the 19th and 20th use 59.6 kg.
  assert.equal(w.burnt, 5 * (1320 + 400) + 2 * (1311 + 400));
  assert.equal(w.deficit, w.burnt - 9800);
  assert.equal(w.counted, 7);
  assert.equal(w.expectedKg, -0.3); // 2222 / 7700
  assert.deepEqual([w.prevKg, w.avgKg, w.actualKg, w.finished], [60.2, 59.8, -0.4, true]);
  assert.equal(weightLink(w), "The scales did about what your calories predicted.");
});

test("week: unlogged, half-logged and unfinished days never count as a deficit", () => {
  const rows = [{ day: "2026-12-28", eaten: 1500, moved: null }, { day: "2026-12-29", eaten: 300, moved: 500 }, { day: "2026-12-30", eaten: 900, moved: 100 }];
  const weights = [{ day: "2026-12-28", kg: 60 }];
  const w = weekEnergy("2026-12-28", "2026-12-30", rows, weights, null);
  assert.deepEqual(w.days.map((d) => d.status), ["counted", "part", "today", "future", "future", "future", "future"]);
  assert.equal(w.counted, 1);
  assert.equal(w.deficit, -180); // ate more than burnt: a surplus
  assert.equal(w.actualKg, null);
  assert.match(weightLink(w), /^Weigh in/);
  assert.equal(weekEnergy("2026-12-21", "2026-12-30", [], weights, null).days[0].status, "empty");
  // With no weight at all there's nothing to work the burn out from.
  const none = weekEnergy("2026-12-28", "2026-12-30", rows, [], null);
  assert.deepEqual([none.counted, none.expectedKg, none.days[0].burnt], [0, null, null]);
});

test("week: a total typed from the Fitness app beats the estimate", () => {
  const rows = [{ day: "2026-12-14", eaten: 1500, moved: 300, fix: { moved: null, total: 2000, eaten: null } }, { day: "2026-12-15", eaten: 1500, moved: 300 }];
  const w = weekEnergy("2026-12-14", "2026-12-30", rows, [{ day: "2026-12-14", kg: 60 }], null);
  assert.deepEqual(w.days.slice(0, 2).map((d) => [d.burnt, d.deficit]), [[2000, 500], [1620, 120]]);
  assert.equal(weekEnergy("2026-12-14", "2026-12-30", rows, [], null).days[0].burnt, 2000); // no weight needed
  assert.equal(dayFix(null, null, null), "clear");
  assert.deepEqual(dayFix(300.4, 2000, null), { moved: 300, total: 2000, eaten: null });
  assert.deepEqual(dayFix(null, null, 1650), { moved: null, total: null, eaten: 1650 });
  assert.deepEqual([dayFix(2000, 300, null), dayFix(-1, null, null), dayFix(null, 20, null), dayFix(null, null, 99999)], [null, null, null, null]);
});

test("week: says so when the scales and the calories disagree", () => {
  const at = (kg: number) => [{ day: "2026-12-10", kg: 60 }, { day: "2026-12-16", kg }];
  assert.match(weightLink(weekEnergy("2026-12-14", "2026-12-30", fullWeek(1400, 400), at(61), null)), /weighed more/);
  assert.match(weightLink(weekEnergy("2026-12-14", "2026-12-30", fullWeek(1400, 400), at(58.5), null)), /weighed less/);
  assert.match(weightLink(weekEnergy("2026-12-14", "2026-12-30", fullWeek(1400, 400).slice(0, 3), at(60), null)), /Only 3 of 7/);
  assert.deepEqual([kgChange(-0.4), kgChange(0.25), kgChange(0)], ["0.4 kg lighter", "0.3 kg heavier", "about the same"]);
});

// ------------------------------------------------------------------ security
test("every page checks sign-in itself, before anything else", () => {
  const pages = (readdirSync("app/(app)", { recursive: true }) as string[]).filter((f) => f.endsWith("page.tsx"));
  assert.ok(pages.length >= 18);
  for (const p of pages) assert.match(readFileSync(`app/(app)/${p}`, "utf8"), /export default async function \w+\(.*\) \{\n  await requireUser\(\);/, `${p} doesn't check sign-in`);
});

test("every action that changes something checks sign-in first", () => {
  const src = readFileSync("app/(app)/actions.ts", "utf8");
  for (const [, name, body] of src.matchAll(/export async function (\w+)\([^\n]*\{\n([^\n]*)/g)) if (name !== "signOutAction") assert.match(body, /await guard\(\)/, `${name} doesn't check sign-in`);
});

test("private keys: only the exact key gets in", () => {
  process.env.TEST_KEY = "right-key";
  const ask = (k: string) => bearerOk({ headers: { get: () => k } } as unknown as Request, "TEST_KEY");
  assert.equal(ask("Bearer right-key"), true);
  assert.equal(ask("Bearer wrong-key"), false);
  assert.equal(ask("Bearer right-k\u00e9y"), false); // used to cause an error
  assert.equal(ask(""), false);
  delete process.env.TEST_KEY;
  assert.equal(ask("Bearer "), false);
});

test("centre: sleep can be typed to the minute", () => {
  assert.equal(sleepText(typedSleep("7", "20")), "7h 20m");
  assert.equal(sleepText(typedSleep("6", "59")), "6h 59m");
  assert.equal(typedSleep("8", ""), 8);
  assert.equal(typedSleep("", ""), null);
  assert.equal(typedSleep("7", "75"), null);
  assert.equal(typedSleep("25", "0"), null);
});

import { pastOrToday } from "../lib/dates.ts";

test("a weight can be for today or a past day, never the future", () => {
  assert.equal(pastOrToday("", "2026-12-30"), "2026-12-30");
  assert.equal(pastOrToday("2026-12-30", "2026-12-30"), "2026-12-30");
  assert.equal(pastOrToday("2026-12-27", "2026-12-30"), "2026-12-27");
  assert.equal(pastOrToday("2026-12-31", "2026-12-30"), null);
  assert.equal(pastOrToday("2026-02-31", "2026-12-30"), null);
  assert.equal(pastOrToday("0026-12-27", "2026-12-30"), null);
  assert.equal(pastOrToday("yesterday", "2026-12-30"), null);
});

test("evening email: calories left box", () => {
  const day = (eaten: number, burnt = 0) => ({ eaten, burnt, goal: 1500 + burnt, left: 1500 + burnt - eaten, protein: 80 });
  assert.equal(calorieHeadline(day(1190, 400)).big, "710 kcal left");
  assert.equal(calorieHeadline(day(1620)).big, "120 kcal over");
  assert.equal(calorieHeadline(day(1500)).big, "0 kcal left");
  assert.equal(calorieHeadline(day(0)).big, "No food logged"); // never "1,500 left" on a day nothing was typed in
  const box = calorieBox(day(1190, 400));
  assert.ok(box.includes("1,190 eaten of 1,900") && box.includes("goal includes 400 burnt moving") && box.includes("80 g protein"));
  assert.ok(calorieBox({ ...day(900), steps: 9400 }).includes("9,400 steps"));
  assert.ok(calorieBox(day(3000)).includes('width="100%" height="10"')); // the bar never overflows
});
