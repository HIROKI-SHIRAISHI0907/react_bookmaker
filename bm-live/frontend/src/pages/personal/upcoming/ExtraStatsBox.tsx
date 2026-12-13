// 試合予定の詳細: 時間帯別のゴールと、切り替えで見る統計（2026-12-13 追加・同日 1 つのボックスにまとめ、順位とアイコンを追加）
//  GET /v1/api/upcoming-detail/extra-stats。統計 CSV から作った統計（B006）があるチームだけ出る。
//  ・基本は「時間帯別のゴール」。切り替えで イエローカード / 退場者が出た試合 / 移動距離別（アウェー時）/ 天気別
//  ・数字の横の「N位」は同じリーグ・シーズンの中の順位（1試合平均で比較。得点・カードは多い順、失点は少ない順、状況別は勝ち点の多い順）
//  ・上に、この統計から作ったアイコン（上り調子・終盤に強い など）を出す
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info, TrendingDown, TrendingUp } from "lucide-react";
import { Skeleton } from "../../../components/ui/skeleton";
import { fetchUpcomingExtraStats } from "../../../api/upcoming/upcomingDetailapi";
import type { BadgeTone, RecordRow, RedCardStats, StatLine, TeamBadge, TeamExtraStats } from "../../../api/upcoming/upcomingDetailtypes";

type Tab = "goals" | "stats" | "flow" | "yellow" | "red" | "distance" | "weather";

const TABS: { value: Tab; label: string }[] = [
  { value: "goals", label: "時間帯別のゴール" },
  { value: "stats", label: "スタッツ" },
  { value: "flow", label: "試合の流れ" },
  { value: "yellow", label: "イエローカード" },
  { value: "red", label: "退場者が出た試合" },
  { value: "distance", label: "移動距離（アウェー時）" },
  { value: "weather", label: "天気" },
];

const TONE_CLASS: Record<BadgeTone, string> = {
  GOOD: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200",
  BAD: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-200",
  INFO: "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950/40 dark:text-sky-200",
};

const fmt2 = (n: number, d: number) => (d > 0 ? (n / d).toFixed(2) : "-");
const record = (r: { games: number; win: number; draw: number; lose: number }) => (r.games > 0 ? `${r.win}勝${r.draw}分${r.lose}敗` : "-");

/** 「N位」（上位 3 は緑、下位 3 は赤） */
function Rank({ r, of }: { r: number | null | undefined; of: number }) {
  if (r == null || of <= 0) return null;
  const tone = r <= 3 ? "text-emerald-600" : of > 6 && r > of - 3 ? "text-rose-600" : "text-muted-foreground";
  return (
    <span className={`ml-0.5 text-[9px] ${tone}`} title={`リーグ ${of} チーム中 ${r} 位`}>
      {r}位
    </span>
  );
}

function Badges({ t }: { t: TeamExtraStats }) {
  const list = t.badges ?? [];
  return (
    <div className="min-w-0">
      <div className="mb-1 flex flex-wrap items-baseline gap-x-2">
        <span className="truncate text-xs font-bold">{t.team}</span>
        {t.ppg != null && (
          <span className="text-[10px] text-muted-foreground">
            勝ち点 {t.ppg.toFixed(2)}/試合
            <Rank r={t.ppgRank} of={t.leagueTeams} />
          </span>
        )}
      </div>
      {list.length === 0 ? (
        <div className="text-[10px] text-muted-foreground">目立つ傾向はありません</div>
      ) : (
        <ul className="flex flex-wrap gap-1">
          {list.map((b: TeamBadge) => (
            <li
              key={b.code}
              title={`${b.category}：${b.detail}`}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${TONE_CLASS[b.tone] ?? TONE_CLASS.INFO}`}
              data-testid={`extra-badge-${b.code}`}
            >
              {b.tone === "GOOD" ? <TrendingUp className="h-3 w-3" /> : b.tone === "BAD" ? <TrendingDown className="h-3 w-3" /> : <Info className="h-3 w-3" />}
              {b.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 時間帯別の表（ゴール / イエローカード） */
function SegmentTable({ h, a, kind }: { h: TeamExtraStats; a: TeamExtraStats; kind: "goals" | "yellow" }) {
  const [mode, setMode] = useState<"total" | "avg">("avg");
  const order = Array.from(new Map([...h.segments, ...a.segments].map((s) => [s.order, s.segment])).entries()).sort((x, y) => x[0] - y[0]);
  const pick = (t: TeamExtraStats, o: number) => t.segments.find((s) => s.order === o);
  const val = (t: TeamExtraStats, n: number) => (mode === "total" ? String(n) : fmt2(n, t.segmentGames));
  const cols =
    kind === "goals"
      ? [
          { t: h, label: "得点", get: (o: number) => pick(h, o)?.goalsFor ?? 0, rank: (o: number) => pick(h, o)?.goalsForRank, tone: "bg-emerald-500" },
          { t: h, label: "失点", get: (o: number) => pick(h, o)?.goalsAgainst ?? 0, rank: (o: number) => pick(h, o)?.goalsAgainstRank, tone: "bg-rose-500" },
          { t: a, label: "得点", get: (o: number) => pick(a, o)?.goalsFor ?? 0, rank: (o: number) => pick(a, o)?.goalsForRank, tone: "bg-emerald-500" },
          { t: a, label: "失点", get: (o: number) => pick(a, o)?.goalsAgainst ?? 0, rank: (o: number) => pick(a, o)?.goalsAgainstRank, tone: "bg-rose-500" },
        ]
      : [
          { t: h, label: "枚数", get: (o: number) => pick(h, o)?.yellow ?? 0, rank: (o: number) => pick(h, o)?.yellowRank, tone: "bg-amber-400" },
          { t: a, label: "枚数", get: (o: number) => pick(a, o)?.yellow ?? 0, rank: (o: number) => pick(a, o)?.yellowRank, tone: "bg-amber-400" },
        ];
  const max = Math.max(1, ...order.flatMap(([o]) => cols.map((c) => c.get(o) / (mode === "avg" && c.t.segmentGames > 0 ? c.t.segmentGames : 1))));
  if (h.segmentGames === 0 && a.segmentGames === 0) return <div className="text-xs text-muted-foreground">時間帯別のデータがありません</div>;
  const span = kind === "goals" ? 2 : 1;
  return (
    <div className="space-y-2">
      <div className="flex gap-1 text-[11px]">
        {(["avg", "total"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`rounded-full border px-2 py-0.5 ${mode === m ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}
          >
            {m === "total" ? "合計" : "1試合平均"}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[320px] text-[11px]">
          <thead>
            <tr className="text-muted-foreground">
              <th className="w-12 text-left font-normal">時間帯</th>
              <th className="text-left font-normal" colSpan={span}>
                <div className="truncate">{h.team}（{h.segmentGames}試合）</div>
              </th>
              <th className="text-left font-normal" colSpan={span}>
                <div className="truncate">{a.team}（{a.segmentGames}試合）</div>
              </th>
            </tr>
            <tr className="text-[10px] text-muted-foreground">
              <th />
              {cols.map((c, i) => (
                <th key={i} className="text-left font-normal">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {order.map(([o, seg]) => (
              <tr key={o} className={seg === "46-50" ? "border-t" : ""}>
                <td className="py-0.5 font-mono">{seg}</td>
                {cols.map((c, i) => {
                  const v = c.get(o);
                  const shown = mode === "avg" && c.t.segmentGames > 0 ? v / c.t.segmentGames : v;
                  return (
                    <td key={i} className="py-0.5 pr-2">
                      <div className="flex items-center gap-1">
                        <span className="w-12 shrink-0 whitespace-nowrap text-right font-mono tabular-nums">
                          {val(c.t, v)}
                          <Rank r={c.rank(o)} of={c.t.leagueTeams} />
                        </span>
                        <div className="h-1.5 w-full rounded bg-muted">
                          <div className={`h-1.5 rounded ${c.tone}`} style={{ width: `${(shown * 100) / max}%` }} />
                        </div>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
            {kind === "goals" && (
              <>
                <tr className="border-t font-bold">
                  <td className="pt-1">前半</td>
                  {[
                    { t: h, v: h.firstHalfFor, r: h.firstHalfForRank },
                    { t: h, v: h.firstHalfAgainst, r: h.firstHalfAgainstRank },
                    { t: a, v: a.firstHalfFor, r: a.firstHalfForRank },
                    { t: a, v: a.firstHalfAgainst, r: a.firstHalfAgainstRank },
                  ].map((c, i) => (
                    <td key={i} className="pt-1 font-mono">
                      {val(c.t, c.v)}
                      <Rank r={c.r} of={c.t.leagueTeams} />
                    </td>
                  ))}
                </tr>
                <tr className="font-bold">
                  <td>後半</td>
                  {[
                    { t: h, v: h.secondHalfFor, r: h.secondHalfForRank },
                    { t: h, v: h.secondHalfAgainst, r: h.secondHalfAgainstRank },
                    { t: a, v: a.secondHalfFor, r: a.secondHalfForRank },
                    { t: a, v: a.secondHalfAgainst, r: a.secondHalfAgainstRank },
                  ].map((c, i) => (
                    <td key={i} className="font-mono">
                      {val(c.t, c.v)}
                      <Rank r={c.r} of={c.t.leagueTeams} />
                    </td>
                  ))}
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function YellowSummary({ h, a }: { h: TeamExtraStats; a: TeamExtraStats }) {
  return (
    <div className="mb-3 grid grid-cols-2 gap-2 text-[11px]">
      {[h, a].map((t) => (
        <div key={t.team} className="min-w-0 rounded-lg bg-muted/60 px-2 py-1.5">
          <div className="truncate font-bold">{t.team}</div>
          <div>
            自チーム {fmt2(t.yellow, t.games)} 枚/試合
            <Rank r={t.yellowRank} of={t.leagueTeams} />
          </div>
          <div className="text-muted-foreground">
            相手 {fmt2(t.oppYellow, t.games)} 枚/試合
            <Rank r={t.oppYellowRank} of={t.leagueTeams} />
          </div>
        </div>
      ))}
    </div>
  );
}

function RedBlock({ label, r }: { label: string; r: RedCardStats | null }) {
  if (!r || r.games === 0) {
    return (
      <div className="rounded-lg bg-muted/60 px-2 py-1.5">
        <div className="text-[10px] text-muted-foreground">{label}</div>
        <div className="text-[11px]">該当する試合なし</div>
      </div>
    );
  }
  return (
    <div className="rounded-lg bg-muted/60 px-2 py-1.5 text-[11px]">
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div className="font-bold">
        {r.games}試合 {record(r)}
        <Rank r={r.rank} of={r.rankOf} />
      </div>
      <div className="font-mono">
        平均 {fmt2(r.goalsFor, r.games)} - {fmt2(r.goalsAgainst, r.games)}
      </div>
      {r.timedGames > 0 && (
        <div className="font-mono text-[10px] text-muted-foreground" title="最初に退場が出た時間帯より後（その時間帯の中は数えない）">
          退場後 {fmt2(r.afterFor, r.timedGames)} - {fmt2(r.afterAgainst, r.timedGames)}（{r.timedGames}試合）
        </div>
      )}
    </div>
  );
}

function RecordTable({ rows, highlight }: { rows: RecordRow[]; highlight?: string | null }) {
  const shown = rows.filter((r) => r.games > 0);
  if (shown.length === 0) return <div className="text-[11px] text-muted-foreground">該当する試合なし</div>;
  return (
    <table className="w-full text-[11px]">
      <tbody>
        {shown.map((r) => (
          <tr key={r.band} className={highlight && r.band === highlight ? "bg-amber-50 font-bold dark:bg-amber-950/40" : ""}>
            <td className="py-0.5 pr-2">{r.label}</td>
            <td className="py-0.5 pr-2 text-right font-mono tabular-nums">{r.games}試合</td>
            <td className="whitespace-nowrap py-0.5 pr-2">
              {record(r)}
              <Rank r={r.rank} of={r.rankOf} />
            </td>
            <td className="py-0.5 text-right font-mono">
              {fmt2(r.goalsFor, r.games)}-{fmt2(r.goalsAgainst, r.games)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function source(t: TeamExtraStats): string {
  if (t.source === "FINISHED") return `終了済の試合から（${t.leagueTeams}チーム）`;
  if (!t.season) return "データなし";
  return `${t.season}${t.otherLeague && t.league ? `・${t.league}` : ""}（${t.leagueTeams}チーム）`;
}

/** スタッツ（自チーム・相手の1試合平均を両チーム並べる） */
function StatsTable({ h, a }: { h: TeamExtraStats; a: TeamExtraStats }) {
  const keys = Array.from(new Map([...(h.statLines ?? []), ...(a.statLines ?? [])].map((l) => [l.key, l.label])).entries());
  if (keys.length === 0) return <div className="text-xs text-muted-foreground">スタッツのデータがありません</div>;
  const pick = (t: TeamExtraStats, k: string): StatLine | undefined => (t.statLines ?? []).find((l) => l.key === k);
  const v = (x: number | null | undefined, unit: string) => (x == null ? "-" : `${x.toFixed(unit === "%" ? 1 : 2)}${unit === "%" ? "%" : ""}`);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[320px] text-[11px]">
        <thead>
          <tr className="text-muted-foreground">
            <th className="text-left font-normal">1試合平均</th>
            <th className="text-left font-normal" colSpan={2}>
              <div className="truncate">{h.team}</div>
            </th>
            <th className="text-left font-normal" colSpan={2}>
              <div className="truncate">{a.team}</div>
            </th>
          </tr>
          <tr className="text-[10px] text-muted-foreground">
            <th />
            <th className="text-left font-normal">自チーム</th>
            <th className="text-left font-normal">相手</th>
            <th className="text-left font-normal">自チーム</th>
            <th className="text-left font-normal">相手</th>
          </tr>
        </thead>
        <tbody>
          {keys.map(([k, label]) => {
            const hl = pick(h, k);
            const al = pick(a, k);
            const unit = hl?.unit ?? al?.unit ?? "";
            return (
              <tr key={k} className="border-t">
                <td className="py-1 pr-2">{label}</td>
                <td className="py-1 pr-2 font-mono">
                  {v(hl?.forValue, unit)}
                  <Rank r={hl?.forRank} of={h.leagueTeams} />
                </td>
                <td className="py-1 pr-2 font-mono text-muted-foreground">
                  {v(hl?.againstValue, unit)}
                  <Rank r={hl?.againstRank} of={h.leagueTeams} />
                </td>
                <td className="py-1 pr-2 font-mono">
                  {v(al?.forValue, unit)}
                  <Rank r={al?.forRank} of={a.leagueTeams} />
                </td>
                <td className="py-1 font-mono text-muted-foreground">
                  {v(al?.againstValue, unit)}
                  <Rank r={al?.againstRank} of={a.leagueTeams} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** 試合の流れ */
function FlowBlock({ t }: { t: TeamExtraStats }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 truncate text-xs font-bold">{t.team}</div>
      {t.flowGames === 0 ? (
        <div className="text-[11px] text-muted-foreground">時間帯別のデータがありません</div>
      ) : (
        <>
          <RecordTable rows={t.flow ?? []} />
          <div className="mt-1 flex flex-wrap gap-x-3 text-[11px]">
            <span>
              逆転勝ち {t.comebackWins}試合
              <Rank r={t.comebackWinsRank} of={t.leagueTeams} />
            </span>
            <span>
              リードを守れなかった {t.leadsLost}試合
              <Rank r={t.leadsLostRank} of={t.leagueTeams} />
            </span>
          </div>
          <div className="text-[10px] text-muted-foreground">{t.flowGames}試合（時間帯別のデータがある試合）</div>
        </>
      )}
    </div>
  );
}

export default function ExtraStatsBox({ country, league, home, away }: { country: string; league: string; home: string; away: string }) {
  const [tab, setTab] = useState<Tab>("goals");
  const q = useQuery({
    queryKey: ["upcoming-extra-stats", country, league, home, away],
    queryFn: () => fetchUpcomingExtraStats({ country, league, home, away }),
    enabled: !!home && !!away,
    staleTime: 300_000,
  });
  if (q.isLoading) return <Skeleton className="h-48 w-full rounded-2xl" />;
  if (q.error || !q.data) return null; // 補助の統計なので、取れなくても画面は止めない
  const { home: h, away: a, travelKm, travelBand } = q.data;
  if (h.games === 0 && a.games === 0) return null;
  const travelLabel = travelBand ? a.distance.find((r) => r.band === travelBand)?.label ?? null : null;

  return (
    <section className="rounded-2xl border bg-card p-4" data-testid="extra-stats">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold">時間帯別のゴールと傾向</h2>
        <span className="text-[10px] text-muted-foreground">
          {h.team}: {source(h)} / {a.team}: {source(a)}
        </span>
      </div>

      <div className="mb-3 grid gap-3 sm:grid-cols-2" data-testid="extra-badges">
        <Badges t={h} />
        <Badges t={a} />
      </div>

      <div className="mb-3 flex flex-wrap gap-1" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => setTab(t.value)}
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${tab === t.value ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "goals" && <SegmentTable h={h} a={a} kind="goals" />}

      {tab === "stats" && <StatsTable h={h} a={a} />}

      {tab === "flow" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <FlowBlock t={h} />
          <FlowBlock t={a} />
        </div>
      )}

      {tab === "yellow" && (
        <>
          <YellowSummary h={h} a={a} />
          <SegmentTable h={h} a={a} kind="yellow" />
        </>
      )}

      {tab === "red" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {[h, a].map((t) => (
            <div key={t.team} className="min-w-0 space-y-1.5">
              <div className="truncate text-xs font-bold">{t.team}</div>
              <RedBlock label="自チームに退場者" r={t.ownRed} />
              <RedBlock label="相手に退場者" r={t.oppRed} />
            </div>
          ))}
        </div>
      )}

      {tab === "distance" && (
        <>
          <div className="mb-2 text-[11px]">
            {travelKm != null ? `今回の移動距離 約 ${travelKm.toLocaleString()}km${travelLabel ? `（${travelLabel}）` : ""}` : "本拠地が登録されていないため、今回の距離は分かりません"}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { t: h, hl: null },
              { t: a, hl: travelBand },
            ].map(({ t, hl }) => (
              <div key={t.team} className="min-w-0">
                <div className="mb-1 truncate text-xs font-bold">{t.team}</div>
                {t.noLocation ? <div className="text-[11px] text-muted-foreground">本拠地が登録されていません</div> : <RecordTable rows={t.distance} highlight={hl} />}
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "weather" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {[h, a].map((t) => (
            <div key={t.team} className="min-w-0">
              <div className="mb-1 truncate text-xs font-bold">{t.team}</div>
              <RecordTable rows={t.weather.slice(0, 5)} />
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 text-[10px] text-muted-foreground">
        ※「N位」は同じリーグ・シーズンの中の順位（1試合平均で比較。得点・カード・スタッツの自チームは多い順、失点・スタッツの相手は少ない順、退場・距離・天気・試合の流れは勝ち点の多い順）。平均は 得点-失点。
        {(h.source === "FINISHED" || a.source === "FINISHED") && " 統計CSVがまだ無いリーグは、終了済の試合から作っています（取れていない試合があると少なめになります）。"}
        {tab === "goals" && " 41-45 は前半の終わり（アディショナルタイムを含む）、AT は後半のアディショナルタイム。"}
        {tab === "distance" && " 本拠地どうしの直線距離。今回と同じ距離の区分を黄色にしています。"}
      </div>
    </section>
  );
}
