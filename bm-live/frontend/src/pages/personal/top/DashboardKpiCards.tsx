// 数字カード（ライブ・今日のゴール・これから・終了）
//  今日のゴール → ライブ中の試合があればライブ一覧、なければ本日の試合結果へスクロール（2026-12-02）
//  今日これから → これからの試合の「今日」（/upcoming?hours=today）
//  今日終了 → 本日の試合結果へスクロール
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import type { DashboardSummaryResponse } from "../../../api/dashboard/types";
import { LiveDot, formatKickoff } from "./parts";
import { UPCOMING_PATH } from "./DashboardUpcoming";
import { TODAY_PERIOD } from "./DashboardUpcomingMatches";

/** 本日の試合結果セクションの id（DashboardResults と合わせる） */
export const RESULTS_SECTION_ID = "section-results";
/** ライブ一覧セクションの id（DashboardLiveBoard と合わせる） */
export const LIVE_SECTION_ID = "section-live";

const card = "group block rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/40 hover:bg-muted/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}
const scrollToResults = () => scrollTo(RESULTS_SECTION_ID);

function CardTitle({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-between text-xs text-muted-foreground">
      {children}
      <ChevronRight className="h-3.5 w-3.5 opacity-40 transition-opacity group-hover:opacity-100" />
    </div>
  );
}

export default function DashboardKpiCards({ s }: { s: DashboardSummaryResponse | undefined }) {
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <div className="rounded-xl border border-rose-500/30 bg-gradient-to-br from-rose-500/15 to-rose-500/5 p-4">
        <div className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-300">
          <LiveDot />
          ライブ中
        </div>
        <div className="mt-1 text-3xl font-black">
          {s?.liveCount ?? "-"}
          <span className="ml-1 text-sm font-medium text-muted-foreground">試合</span>
        </div>
        <div className="text-[11px] text-muted-foreground">ゴールが多い見込み {s?.highGoalLiveCount ?? 0} 試合</div>
      </div>
      <button
        type="button"
        onClick={() => scrollTo((s?.liveCount ?? 0) > 0 ? LIVE_SECTION_ID : RESULTS_SECTION_ID)}
        className={card}
        data-testid="kpi-goals-today"
        title={(s?.liveCount ?? 0) > 0 ? "ライブ中の試合へ" : "本日の試合結果へ"}
      >
        <CardTitle>今日のゴール</CardTitle>
        <div className="mt-1 text-3xl font-black">{s?.goalsToday ?? "-"}</div>
        <div className="text-[11px] text-muted-foreground">1試合平均 {s?.avgGoalsToday ?? "-"}</div>
      </button>
      <Link to={`${UPCOMING_PATH}?hours=${TODAY_PERIOD}`} className={card} data-testid="kpi-upcoming-today" title="これからの試合へ">
        <CardTitle>今日これから</CardTitle>
        <div className="mt-1 text-3xl font-black">{s?.upcomingTodayCount ?? "-"}</div>
        <div className="truncate text-[11px] text-muted-foreground">{s?.nextKickoff ? `次 ${formatKickoff(s.nextKickoff)} ${s.nextHomeTeam} vs ${s.nextAwayTeam}` : "予定なし"}</div>
      </Link>
      <button type="button" onClick={scrollToResults} className={card} data-testid="kpi-finished-today" title="本日の試合結果へ">
        <CardTitle>今日終了</CardTitle>
        <div className="mt-1 text-3xl font-black">{s?.finishedCount ?? "-"}</div>
        <div className="text-[11px] text-muted-foreground">
          番狂わせ {s?.upsetCount ?? 0} ・ 引き分け {s?.drawCount ?? 0}
        </div>
      </button>
    </section>
  );
}
