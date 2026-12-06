// 試合予定の詳細: 試合直前のスタメン・控え・欠場者（2026-12-04 追加）
//  GET /v1/api/upcoming-detail/lineup。キックオフの 20 分前にスクレイパー（B019）が Flashscore から取る。
//  確定スタメンがまだのときは予想スタメン（またはまだ無し）を出し、キックオフまで 5 分ごとに取り直す。
//  主力（最近の試合の半分以上でスタメン）・エース復帰は B016（試合詳細）で取れた最近の試合から判定。
import { useQuery } from "@tanstack/react-query";
import { Ambulance, Ban, Crown, HelpCircle, Shirt, Star, UserX } from "lucide-react";
import { Skeleton } from "../../../components/ui/skeleton";
import { fetchPreMatchLineup } from "../../../api/upcoming/upcomingDetailapi";
import type { LineupMissing, LineupPlayer, TeamLineup } from "../../../api/upcoming/upcomingDetailtypes";

const MISSING_LABEL: Record<LineupMissing["type"], string> = {
  INJURY: "負傷",
  SUSPENSION: "出場停止",
  DOUBTFUL: "出場微妙",
  OTHER: "欠場",
};

const MISSING_CLASS: Record<LineupMissing["type"], string> = {
  INJURY: "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-200",
  SUSPENSION: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200",
  DOUBTFUL: "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950/40 dark:text-sky-200",
  OTHER: "border-gray-300 bg-gray-50 text-gray-700 dark:border-gray-600 dark:bg-gray-900/40 dark:text-gray-200",
};

function MissingIcon({ type }: { type: LineupMissing["type"] }) {
  if (type === "INJURY") return <Ambulance className="h-3 w-3 shrink-0" />;
  if (type === "SUSPENSION") return <Ban className="h-3 w-3 shrink-0" />;
  if (type === "DOUBTFUL") return <HelpCircle className="h-3 w-3 shrink-0" />;
  return <UserX className="h-3 w-3 shrink-0" />;
}

function formatTime(iso: string | null): string {
  if (!iso) return "";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return m ? `${Number(m[2])}/${Number(m[3])} ${m[4]}:${m[5]}` : iso;
}

function PlayerRow({ p }: { p: LineupPlayer }) {
  const tip = p.recentStarts || p.recentGoals ? `最近の試合: スタメン ${p.recentStarts} 回・${p.recentGoals} 得点` : undefined;
  return (
    <li className="flex items-center gap-2 py-0.5 text-xs" title={tip}>
      <span className="w-6 shrink-0 text-right font-mono text-[11px] text-muted-foreground">{p.number ?? ""}</span>
      <span className="min-w-0 truncate">{p.name}</span>
      {p.gk && <span className="shrink-0 rounded border px-1 text-[9px] font-bold text-muted-foreground">GK</span>}
      {p.captain && <span className="shrink-0 rounded border border-amber-300 px-1 text-[9px] font-bold text-amber-700 dark:text-amber-300">C</span>}
      {p.aceReturn && (
        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-emerald-300 bg-emerald-50 px-1.5 text-[9px] font-bold text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200">
          <Star className="h-2.5 w-2.5" />
          エース復帰
        </span>
      )}
    </li>
  );
}

function TeamColumn({ label, t, confirmed }: { label: string; t: TeamLineup; confirmed: boolean }) {
  return (
    <div className="min-w-0 space-y-3">
      <div>
        <div className="truncate text-xs font-bold">{label}</div>
        <div className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
          {t.formation && <span>フォーメーション {t.formation}</span>}
          {t.coach && <span>監督 {t.coach}</span>}
        </div>
      </div>
      <div>
        <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-muted-foreground">
          <Shirt className="h-3 w-3" />
          {confirmed ? "スタメン" : "予想スタメン"}（{t.starters.length}）
        </div>
        {t.starters.length === 0 ? <div className="text-[11px] text-muted-foreground">まだ出ていません</div> : <ul>{t.starters.map((p) => <PlayerRow key={`s-${p.number}-${p.name}`} p={p} />)}</ul>}
      </div>
      {t.bench.length > 0 && (
        <div>
          <div className="mb-1 text-[11px] font-bold text-muted-foreground">控え（{t.bench.length}）</div>
          <ul>{t.bench.map((p) => <PlayerRow key={`b-${p.number}-${p.name}`} p={p} />)}</ul>
        </div>
      )}
      <div>
        <div className="mb-1 text-[11px] font-bold text-muted-foreground">欠場（{t.missing.length}）</div>
        {t.missing.length === 0 ? (
          <div className="text-[11px] text-muted-foreground">なし</div>
        ) : (
          <ul className="space-y-1">
            {t.missing.map((m) => (
              <li key={`m-${m.name}`} className="flex flex-wrap items-center gap-1.5 text-xs" title={m.recentStarts || m.recentGoals ? `最近の試合: スタメン ${m.recentStarts} 回・${m.recentGoals} 得点` : undefined}>
                <span className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 text-[10px] font-bold ${MISSING_CLASS[m.type] ?? MISSING_CLASS.OTHER}`}>
                  <MissingIcon type={m.type} />
                  {MISSING_LABEL[m.type] ?? "欠場"}
                </span>
                <span className="min-w-0 truncate">{m.name}</span>
                {m.keyPlayer && (
                  <span className="inline-flex items-center gap-0.5 rounded-full border border-rose-300 px-1.5 text-[9px] font-bold text-rose-700 dark:border-rose-700 dark:text-rose-200">
                    <Crown className="h-2.5 w-2.5" />
                    主力
                  </span>
                )}
                {m.reason && <span className="text-[10px] text-muted-foreground">{m.reason}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default function LineupBox({
  country,
  league,
  home,
  away,
  at,
  mid,
  live,
}: {
  country: string;
  league: string;
  home: string;
  away: string;
  at: string | null;
  /** 試合ID（試合中の画面から。2026-12-06 追加） */
  mid?: string | null;
  /** 試合中の画面（取れていなければ欄ごと出さない） */
  live?: boolean;
}) {
  const q = useQuery({
    queryKey: ["upcoming-lineup", country, league, home, away, at, mid ?? null],
    queryFn: () => fetchPreMatchLineup({ country, league, home, away, at, mid }),
    enabled: !!home && !!away,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
  if (q.isLoading) return <Skeleton className="h-24 w-full rounded-2xl" />;
  if (q.error) return null; // 補助なので、取れなくても画面は止めない
  const d = q.data;
  if (live && !d?.found) return null; // 試合中の画面では、取れていない試合は欄を出さない
  const confirmed = d?.status === "CONFIRMED";
  return (
    <section className="rounded-2xl border bg-card p-4" data-testid="lineup-box">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold">{live ? "スタメン・控え・欠場者（試合前の発表）" : "スタメン・控え・欠場者"}</h2>
        {d?.found ? (
          <span className="text-[10px] text-muted-foreground">
            <span className={`mr-1.5 rounded-full border px-1.5 py-0.5 font-bold ${confirmed ? "border-emerald-300 text-emerald-700 dark:text-emerald-300" : "border-amber-300 text-amber-700 dark:text-amber-300"}`}>
              {confirmed ? "確定" : d.status === "PREDICTED" ? "予想" : "未発表"}
            </span>
            {formatTime(d.fetchedAt)} 取得
          </span>
        ) : null}
      </div>
      {!d?.found ? (
        <div className="text-xs text-muted-foreground">
          スタメンはキックオフの20分前に取得します（確定スタメンがまだのときはキックオフまで5分ごとに取り直します）。取得後にこの欄に出ます。
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <TeamColumn label={`${home}（ホーム）`} t={d.home} confirmed={confirmed} />
            <TeamColumn label={`${away}（アウェー）`} t={d.away} confirmed={confirmed} />
          </div>
          <ul className="mt-3 space-y-0.5 text-[10px] text-muted-foreground">
            {d.notes.map((n) => (
              <li key={n}>※ {n}</li>
            ))}
            <li>※ 主力 = 最近の試合（試合詳細を取れた試合。{d.home.historyMatches}・{d.away.historyMatches} 試合）の半分以上でスタメンだった選手</li>
          </ul>
        </>
      )}
    </section>
  );
}
