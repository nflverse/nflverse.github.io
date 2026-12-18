// Runs before each render (see _quarto.yml). Adds the update times to the
// datasets: reads the droplet's crontab, published on nflverse/actions, and
// writes data/datasets.yml with each `workflow` turned into readable times to
// data/datasets.generated.yml, which data.qmd lists.
import { parse, stringify } from "stdlib/yaml";

const CRONTAB =
  "https://raw.githubusercontent.com/nflverse/actions/droplet-crontab/crontab";
const IN = "data/datasets.yml";
const OUT = "data/datasets.generated.yml";

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const DAYS = "Sun Mon Tue Wed Thu Fri Sat".split(" ");

type Job = { cron: string; workflow: string };
// When a job runs: `period` in the year, `days` of the week and `times`
type Slot = { period: string; days: number[]; times: number[] };

function warn(msg: string) {
  console.log(Deno.env.get("GITHUB_ACTIONS") ? `::warning::${msg}` : `WARNING: ${msg}`);
}

/** The values of one cron field, e.g. "*\/15", "1,7,13,19" or "9-12" */
function field(spec: string, lo: number, hi: number): number[] {
  const out = new Set<number>();
  for (const part of spec.split(",")) {
    const m = part.match(/^(?:\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/);
    if (!m) throw new Error(`can't read cron field "${spec}"`);
    const from = m[1] ? +m[1] : lo;
    const to = m[2] ? +m[2] : m[1] && !m[3] ? from : hi;
    for (let i = from; i <= to; i += +(m[3] ?? 1)) out.add(i);
  }
  return [...out].sort((a, b) => a - b);
}

/** Runs of consecutive values; with `cycle`, the last one can wrap around */
function runs(values: number[], cycle = 0): [number, number][] {
  const out: [number, number][] = [];
  for (const v of values) {
    const last = out.at(-1);
    if (last && last[1] === v - 1) last[1] = v;
    else out.push([v, v]);
  }
  if (cycle && out.length > 1 && out[0][0] % cycle === (out.at(-1)![1] + 1) % cycle) {
    out[0][0] = out.pop()![0];
  }
  return out;
}

function clock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""}\u00a0${h < 12 ? "AM" : "PM"}`;
}

function slot(cron: string, only?: number[]): Slot | null {
  const [min, hour, dom, month, dow] = cron.split(" ");
  // cron runs on either of the two when both are set
  if (dom !== "*" && dow !== "*") throw new Error(`day of month and weekday in "${cron}"`);
  const months = field(month, 1, 12).filter((m) => !only || only.includes(m));
  if (!months.length) return null;
  const doms = dom === "*" ? null : runs(field(dom, 1, 31));
  const span = (a: string | number, b: string | number) => a === b ? `${a}` : `${a}–${b}`;
  const period = doms
    ? months.map((m) => `${MONTHS[m - 1]} ${doms.map(([a, b]) => span(a, b)).join(", ")}`).join(", ")
    : months.length === 12
    ? ""
    : runs(months, 12).map(([a, b]) => span(MONTHS[a - 1], MONTHS[b - 1])).join(", ");
  const times = field(hour, 0, 23).flatMap((h) => field(min, 0, 59).map((m) => h * 60 + m));
  return { period, days: [...new Set(field(dow, 0, 7).map((d) => d % 7))].sort(), times };
}

/** "5 AM and 5 PM"; more than four times a day as "every 15 minutes, ..." */
function timesText(times: number[]): string {
  if (times.length <= 4) {
    const t = times.map(clock);
    return t.length < 2 ? t[0] : `${t.slice(0, -1).join(", ")} and ${t.at(-1)}`;
  }
  const perHour = new Map<number, string>();
  for (const t of times) {
    const h = Math.floor(t / 60);
    perHour.set(h, [perHour.get(h), t % 60].filter((x) => x !== undefined).join(","));
  }
  const parts: string[] = [];
  for (const mins of new Set(perHour.values())) {
    const hours = [...perHour].filter(([, m]) => m === mins).map(([h]) => h).sort((a, b) => a - b);
    const n = mins.split(",").length;
    const every = n === 1 ? "hourly" : `every ${60 / n} minutes`;
    const spans = runs(hours, 24).map(([a, b]) =>
      n === 1 ? `${clock(a * 60 + +mins)}–${clock(b * 60 + +mins)}` : `${clock(a * 60)}–${clock((b + 1) * 60)}`
    );
    parts.push(hours.length === 24 ? every : `${every} ${spans.join(", ")}`);
  }
  return parts.join(", ");
}

/** One line per period of the year */
function describe(slots: Slot[]): string[] {
  const periods = new Map<string, string>();
  for (const period of new Set(slots.map((s) => s.period))) {
    // Join the times of the same days, then the days with the same times
    const byDays = new Map<string, Set<number>>();
    for (const s of slots.filter((s) => s.period === period)) {
      const key = s.days.join();
      byDays.set(key, new Set([...(byDays.get(key) ?? []), ...s.times]));
    }
    const byTimes = new Map<string, number[]>();
    for (const [days, times] of byDays) {
      const key = timesText([...times].sort((a, b) => a - b));
      byTimes.set(key, [...(byTimes.get(key) ?? []), ...days.split(",").map(Number)]);
    }
    const text = [...byTimes].map(([times, days]) => {
      if (days.length === 7) return times.startsWith("every") || times.startsWith("hourly") ? times : `daily ${times}`;
      // The week starts on Monday
      const names = days.sort((a, b) => (a + 6) % 7 - (b + 6) % 7).map((d) => DAYS[d]);
      return `${names.join(", ")} ${times}`;
    }).join("; ");
    periods.set(period, text);
  }
  // Join periods with the same times, e.g. "Sep–Jan, Feb 1–15"
  const joined = new Map<string, string[]>();
  for (const [period, text] of periods) joined.set(text, [...(joined.get(text) ?? []), period]);
  return [...joined].map(([text, p]) => {
    const line = p.includes("") ? text : `${p.join(", ")}: ${text}`;
    return line[0].toUpperCase() + line.slice(1);
  });
}

/** The cron line with the months cut down to `only`, for the next update that
 * listings/datasets.html works out in the browser */
function restrict(cron: string, only?: number[]): string {
  if (!only) return cron;
  const f = cron.split(" ");
  f[3] = field(f[3], 1, 12).filter((m) => only.includes(m)).join();
  return f.join(" ");
}

function parseCrontab(text: string): Job[] {
  if (!/^CRON_TZ=America\/New_York$/m.test(text)) {
    throw new Error("the crontab isn't in New York time, which data.qmd says");
  }
  const jobs: Job[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim() || line.startsWith("#") || line.startsWith("CRON_TZ=")) continue;
    const m = line.match(/^((?:\S+\s+){4}\S+)\s+gh workflow run (\S+) -R nflverse\/(\S+)$/);
    if (m) jobs.push({ cron: m[1].replace(/\s+/g, " "), workflow: `${m[3]}/${m[2]}` });
    else warn(`Can't read this crontab line: ${line}`);
  }
  return jobs;
}

let jobs: Job[];
try {
  const r = await fetch(CRONTAB);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  jobs = parseCrontab(await r.text());
} catch (err) {
  // Offline, keep the times of the last render. A CI build has none and fails,
  // which leaves the deployed site as it is.
  const old = await Deno.stat(OUT).catch(() => null);
  if (!old) throw err;
  warn(`No new update times: ${(err as Error).message}`);
  Deno.exit(0);
}

// deno-lint-ignore no-explicit-any
const datasets = parse(await Deno.readTextFile(IN)) as any[];
for (const d of datasets) {
  if (!d.workflow) continue;
  try {
    const mine = jobs.filter((j) => j.workflow === d.workflow);
    if (!mine.length) throw new Error(`${d.workflow} isn't in the crontab`);
    const slots = mine.map((j) => slot(j.cron, d.months));
    d.updates = describe(slots.filter((s) => s !== null));
    d.crons = mine.filter((_, i) => slots[i]).map((j) => restrict(j.cron, d.months));
  } catch (err) {
    warn(`${d.title}: ${(err as Error).message}`);
    d.updates = ["See the status page"];
  }
}

// Only when it changed: quarto preview would render again
const text = `# Written by scripts/schedule.ts, edit datasets.yml\n${stringify(datasets)}`;
if (text !== await Deno.readTextFile(OUT).catch(() => "")) await Deno.writeTextFile(OUT, text);
