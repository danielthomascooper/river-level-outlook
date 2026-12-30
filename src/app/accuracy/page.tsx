import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import type { ReactNode } from "react";
import { aboutShare, blockOf, risesOf, type AccCell, type Block, type OfficialCheck, type Tier } from "@/lib/accuracy";
import { getLatest, getOfficialCheck, getSkill, getSkillNew, hasData, labelsOf, type SkillHourly, type ThresholdKey } from "@/lib/data";
import { inTen } from "@/lib/format";
import { RISE_WORDING } from "@/lib/gaugestate";

export const metadata: Metadata = pageMeta({
  title: "How accurate are the river level forecasts?",
  description: "How often the river level forecasts caught high water in testing, how often they were wrong, and how accuracy differs between gauges in England and Wales.",
  path: "/accuracy",
});

type Labels = Record<ThresholdKey, string>;
const TIERS: { k: Tier; name: string }[] = [{ k: "likely", name: "Shown as likely" }, { k: "either", name: "Shown as possible or likely" }];
const LEVELS: ThresholdKey[] = ["q90", "q95", "q99"];
const years = (period: string) => period.replace(/(\d{4})-\d{2}-\d{2}/g, "$1").replace(/,.*$/, "");
const n0 = (v: number) => v.toLocaleString("en-GB");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const daysAhead = (n: number) => `${n} ${n === 1 ? "day" : "days"} ahead`;
const ten = (v: number | null | undefined) => inTen(v).replaceAll(" ", "\u00a0");

function Q({ q, id, open, children }: { q: string; id?: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="group faq" open={open}>
      <summary><h2>{q}</h2></summary>
      <div className="faq-a" id={id}>{children}</div>
    </details>
  );
}

function Grid({ name, cols, rows, wide }: { name: string; wide?: boolean; cols: string[]; rows: { head: string; cells: ReactNode[] }[] }) {
  return (
    <table className={wide ? "acctable wide" : "acctable"}>
      <caption>{name}</caption>
      <thead><tr><td />{cols.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.head}><th scope="row">{r.head}</th>{r.cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

const AllDays = () => <p className="sub small">All days, including days the river was already above the level.</p>;

function ByDay({ b, what, labels }: { b: Block; what: "caught" | "false"; labels: Labels }) {
  const fig = (q: ThresholdKey, lead: number, t: Tier) => ten(b.at(q, lead, t)?.[what]);
  return (
    <>
      {b.basis === "all" && <AllDays />}
      {b.rows.length > 0 && TIERS.map((t) => (
        <Grid key={t.k} name={t.name} cols={b.leads.map(daysAhead)}
          rows={b.rows.map((q) => ({ head: labels[q], cells: b.leads.map((l) => fig(q, l, t.k)) }))} />
      ))}
      {b.partial.map(({ q, leads }) => (
        <p key={q} className="sub small">
          {labels[q]} is shown {list(leads.map(daysAhead))} only: {leads.map((l) => `${fig(q, l, "likely")} as likely, ${fig(q, l, "either")} as possible or likely`).join("; ")}.
        </p>
      ))}
    </>
  );
}

function ByLevel({ b, labels }: { b: Block; labels: Labels }) {
  const at = LEVELS.flatMap((q) => b.leads.filter((l) => b.at(q, l, "likely")).map((l) => ({ q, l })));
  return (
    <>
      {b.basis === "all" && <AllDays />}
      {TIERS.map((t) => (
        <Grid key={t.k} name={t.name} wide cols={["Caught", "False alarms"]} rows={at.map(({ q, l }) => {
          const f = b.at(q, l, t.k);
          return { head: `${labels[q]}, ${l} ${l === 1 ? "day" : "days"}`, cells: [ten(f?.caught), ten(f?.false)] };
        })} />
      ))}
    </>
  );
}

const head = (b: Block | null, t: Tier) => b?.at("q90", 1, t) ?? null;

function caughtLine(b: Block, labels: Labels): string | null {
  const a = head(b, "likely"), e = head(b, "either");
  if (!a || !e) return null;
  const of = b.basis === "rise" ? `Of the times a river rose above ${labels.q90}` : `Of the days a river was above ${labels.q90}`;
  return `${of}, ${ten(a.caught)} had been shown as likely a day ahead, and ${ten(e.caught)} as possible or likely.`;
}
function falseLine(b: Block, labels: Labels): string | null {
  const a = head(b, "likely"), e = head(b, "either");
  if (!a || !e) return null;
  return `When ${labels.q90} was shown as likely a day ahead, the river stayed below it ${ten(a.false)} times; as possible or likely, ${ten(e.false)}.`;
}
function besideLine(b: Block, main: Block | null, where: string, labels: Labels): string | null {
  const a = head(b, "likely"), m = main?.basis === b.basis ? head(main, "likely") : null;
  if (!a) return null;
  const of = b.basis === "rise" ? `rises above ${labels.q90}` : `days above ${labels.q90}`;
  return `${cap(where)}, ${ten(a.caught)} ${of} had been shown as likely a day ahead${m ? `; at the main gauges, ${ten(m.caught)}` : ""}.`;
}

const hourlyRows = (h: SkillHourly | undefined) =>
  ([["q90", h?.raised], ["q95", h?.high]] as const).flatMap(([q, x]) => (x ? [{ q, x }] : []));

function Notice({ h, labels }: { h: SkillHourly; labels: Labels }) {
  const rows = hourlyRows(h), { q, x } = rows[0];
  return (
    <>
      <p>
        Of the times a river rose above {labels[q]}, {ten(x.cut50.ahead6.hit_rate)} had been shown as likely at
        least 6 hours before, and {ten(x.cut50.ahead12.hit_rate)} at least 12 hours before.
      </p>
      {TIERS.map((t) => (
        <Grid key={t.k} name={t.name} cols={["6+ hours", "12+ hours", "False alarms"]} rows={rows.map((r) => {
          const c = t.k === "likely" ? r.x.cut50 : r.x.cut30;
          return { head: labels[r.q], cells: [c.ahead6.hit_rate, c.ahead12.hit_rate, c.false_alarm_ratio].map(ten) };
        })} />
      ))}
    </>
  );
}

function saidOf(said: SkillHourly["said"]): { q: string; a: string; table: boolean } | null {
  if (RISE_WORDING === "tiered" && said?.likely && said.possible)
    return { q: "What do “likely” and “possible” mean?", table: true,
      a: `A rise shown as likely within 24 hours came true ${ten(said.likely.came_true)} times, and one shown as possible ${ten(said.possible.came_true)}.` };
  if (RISE_WORDING === "within" && said?.within)
    return { q: "How often does a rise on the map come true?", table: false, a: `A rise shown within 24 hours came true ${ten(said.within.came_true)} times.` };
  if (RISE_WORDING === "by" && said?.by && said.within)
    return { q: "How often does a rise on the map come true?", table: false,
      a: `A rise shown with a time had come by then ${ten(said.by.came_true)} times, and within 24 hours ${ten(said.within.came_true)}.` };
  return null;
}

const pct = (v: number) => `${Math.round(100 * v)}%`;
function AgainstOfficial({ c, high }: { c: OfficialCheck; high: string }) {
  const kinds = [c.alert, c.warning], row = (h: string, f: (k: OfficialCheck["alert"]) => string) => ({ head: h, cells: kinds.map(f) });
  return (
    <>
      <p>
        {high} was showing a day ahead for {aboutShare(c.alert.shown)} official flood alerts and {aboutShare(c.warning.shown)} flood
        warnings, for rivers in England with a gauge here.
      </p>
      <p>
        It does not work the other way round: {high} is not a flood alert. Of the times a river went above {high}, only {pct(c.passed_high_any_message)} had
        an official alert or warning in the 3 days before or the 2 days after.
      </p>
      <Grid name={`${high} shown as possible or likely, a day ahead`} wide cols={["Flood alerts", "Flood warnings"]} rows={[
        row("At any gauge in the area", (k) => `${pct(k.shown)} (${pct(k.interval[0])} to ${pct(k.interval[1])})`),
        row("In areas with one gauge", (k) => pct(k.one_gauge)),
        row("Same areas, days with no alert or warning near", (k) => pct(k.quiet)),
        row("Alerts and warnings counted", (k) => n0(k.events)),
      ]} />
      <p className="sub small">
        Environment Agency river alerts and warnings in the winters ({c.months}) of {list(c.winters)}, against forecasts replayed for those winters. In brackets, the 90% interval. A day
        ahead means 24 hours before the alert or warning was issued, not before any flooding.
      </p>
    </>
  );
}

const gradesLine = (g: Record<string, number>) => `Graded good at ${n0(g.good ?? 0)}, fair at ${n0(g.fair ?? 0)} and limited at ${n0(g.limited ?? 0)}`;

export default function AccuracyPage() {
  if (!hasData()) return <p className="note">No outlook has been published yet.</p>;
  const labels = labelsOf(getLatest());
  const sk = getSkill(), nw = getSkillNew(), wales = nw?.welsh ?? null;
  const main = blockOf(sk.cells), newer = blockOf(nw?.cells), welsh = blockOf(wales?.cells);
  const said = saidOf(sk.hourly?.said);
  const hourly = hourlyRows(sk.hourly);
  const official = getOfficialCheck();

  const groups: { name: string; n: number | null | undefined; cells: AccCell[] }[] = [
    { name: "Main", n: sk.stations, cells: sk.cells },
    ...(nw ? [{ name: "Newer", n: nw.stations, cells: nw.cells }] : []),
    ...(wales ? [{ name: "Wales", n: wales.stations, cells: wales.cells }] : []),
  ].filter((g) => g.n);
  const counted = LEVELS.filter((q) => groups.every((g) => risesOf(g.cells, q) !== null));
  const rises = risesOf(sk.cells, "q90");

  return (
    <>
      <h1>Accuracy</h1>
      {main && (
        <Q q="How often does it catch a rise?" open>
          <p>{caughtLine(main, labels)}</p>
          <ByDay b={main} what="caught" labels={labels} />
        </Q>
      )}
      {main && (
        <Q q="How often is it a false alarm?">
          <p>{falseLine(main, labels)}</p>
          <ByDay b={main} what="false" labels={labels} />
        </Q>
      )}
      {sk.hourly && hourly.length > 0 && (
        <Q q="How much notice does the hourly forecast give?"><Notice h={sk.hourly} labels={labels} /></Q>
      )}
      {said && (
        <Q q={said.q}>
          <p>{said.a}</p>
          {said.table && (
            <Grid name="On the map and gauge pages" cols={["Chance given", "Came true"]} rows={[
              { head: "Likely", cells: ["50% or more", ten(sk.hourly?.said?.likely?.came_true)] },
              { head: "Possible", cells: ["30% to 50%", ten(sk.hourly?.said?.possible?.came_true)] },
            ]} />
          )}
        </Q>
      )}
      {official && <Q q="How does it compare with official flood alerts?" id="official"><AgainstOfficial c={official} high={labels.q95} /></Q>}
      {nw && newer && (
        <Q q="How good is it at newer gauges?" id="newer">
          <p>{besideLine(newer, main, "at the newer gauges in England", labels)}</p>
          <ByLevel b={newer} labels={labels} />
          <p className="sub small">{gradesLine(nw.grades)}. At {n0(nw.no_chances)}, the forecast level is shown without chances.</p>
        </Q>
      )}
      {wales && welsh && (
        <Q q="How good is it in Wales?" id="wales">
          <p>{besideLine(welsh, main, "in Wales", labels)}</p>
          <ByLevel b={welsh} labels={labels} />
          <p className="sub small">{gradesLine(wales.grades)}. Levels from readings since February {wales.record_from}.</p>
        </Q>
      )}
      <Q q="What was it tested on?">
        <p>
          {cap(years(sk.period))}{sk.stations ? `, at ${n0(sk.stations)} main gauges` : ""}{rises !== null ? `, with ${n0(rises)} rises above ${labels.q90}` : ""}.
        </p>
        {groups.length > 0 && (
          <Grid name={counted.length ? "Gauges, and rises a day ahead" : "Gauges"} cols={groups.map((g) => g.name)} rows={[
            { head: "Gauges", cells: groups.map((g) => n0(g.n as number)) },
            ...counted.map((q) => ({ head: labels[q], cells: groups.map((g) => n0(risesOf(g.cells, q) as number)) })),
          ]} />
        )}
        {main?.basis === "rise" && <p className="sub small">A rise counts only if the river was below the level when the forecast was made.</p>}
        {sk.hourly && hourly.length > 0 && (
          <p className="sub small">Hourly forecast: {list(hourly.map(({ q, x }) => `${n0(x.crossings)} rises above ${labels[q]}`))}, each after 3 days below it.</p>
        )}
        {wales && wales.period !== sk.period && <p className="sub small">Wales: {years(wales.period)} only.</p>}
      </Q>
      <Q q="What can’t it do?">
        <ul>
          <li>Rivers can go higher than forecast in a big storm, when more rain falls than the rain forecast said.</li>
          <li>It is weaker in summer than in winter: short, heavy downpours are hard to forecast. About 1 in 8 yearly peaks cannot be foreseen a day ahead.</li>
          <li>The daily forecast gives each day&apos;s highest level, not the hour it happens. Official flood alerts give hours of notice.</li>
          <li>A low chance is not a promise: some rises come with little or no warning here.</li>
          <li>Faulty gauges are held back, but a sensor that drifts slowly can mislead the forecast until it is corrected.</li>
        </ul>
      </Q>
    </>
  );
}
