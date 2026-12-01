// 試合日時補正  /admin/match-date-override（2026-12-01 追加）
//  終了済の試合から作るデータ（ランキング・試合予定の詳細の順位表など）は、試合の日付を
//  「この画面で入れた日時 → 試合予定マスタ（試合 ID で紐づけ）→ リアルタイムの行の record_time」で決める。
//  手動取得（終了済データ取得の取り直し）の行しか無く、試合予定マスタとも紐づかない試合は、日付が分からず集計に入らない。
//  そういう試合に、ここで試合日時を入れる。同じカードの試合予定（試合予定マスタ）を候補として出し、選ぶとその日時が入る。
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, RefreshCw } from "lucide-react";
import {
  ConsoleButton,
  ConsoleField,
  ConsoleInput,
  ConsoleModal,
  ConsoleNotice,
  ConsoleSelect,
  ConsoleTable,
  ConsoleToolbar,
  StatChips,
  StatusBadge,
  type BadgeTone,
  type ConsoleColumn,
} from "../../../api/commonAdminDesign";
import {
  deleteMatchDate,
  fetchMatchDateCandidates,
  fetchMatchDateLeagues,
  fetchMatchDateList,
  saveMatchDate,
  type MatchDateOverrideItem,
  type MatchDateStatus,
} from "../../../api/matchDateOverride/matchDateOverride";

const STATUS: Record<MatchDateStatus, { label: string; tone: BadgeTone }> = {
  UNRESOLVED: { label: "未解決（集計に入らない）", tone: "ng" },
  FUTURE: { label: "試合予定マスタで決まる", tone: "ok" },
  OVERRIDE: { label: "手動設定", tone: "info" },
};

type Filter = "UNRESOLVED" | "ALL";

/** "yyyy-MM-dd HH:mm:ss" → input[type=datetime-local] の値 */
const toLocalInput = (s: string | null) => (s ? s.slice(0, 16).replace(" ", "T") : "");

export default function MatchDateOverridePage() {
  const qc = useQueryClient();
  const [leagueKey, setLeagueKey] = useState("");
  const [filter, setFilter] = useState<Filter>("UNRESOLVED");
  const [editing, setEditing] = useState<MatchDateOverrideItem | null>(null);
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [country, league] = leagueKey ? leagueKey.split("|") : ["", ""];

  const leagues = useQuery({ queryKey: ["match-date-leagues"], queryFn: fetchMatchDateLeagues, staleTime: 10 * 60_000 });
  const list = useQuery({
    queryKey: ["match-date-list", country, league],
    queryFn: () => fetchMatchDateList(country, league),
    enabled: !!country && !!league,
  });
  const candidates = useQuery({
    queryKey: ["match-date-candidates", editing?.home, editing?.away],
    queryFn: () => fetchMatchDateCandidates(editing?.home ?? "", editing?.away ?? ""),
    enabled: !!editing?.home && !!editing?.away,
  });

  const done = (msg: string) => {
    setMessage(msg);
    setError("");
    setEditing(null);
    void qc.invalidateQueries({ queryKey: ["match-date-list", country, league] });
  };
  const save = useMutation({
    mutationFn: () =>
      saveMatchDate({
        matchKey: editing!.matchKey,
        matchId: editing!.matchId,
        country,
        league,
        roundNo: editing!.roundNo,
        home: editing!.home,
        away: editing!.away,
        matchTime: time.replace("T", " "),
        note,
      }),
    onSuccess: (r) => done(r.message),
    onError: (e) => setError((e as Error).message),
  });
  const remove = useMutation({
    mutationFn: (key: string) => deleteMatchDate(key),
    onSuccess: (r) => done(r.message),
    onError: (e) => setError((e as Error).message),
  });

  const rows = useMemo(() => {
    const items = list.data?.items ?? [];
    return filter === "ALL" ? items : items.filter((i) => i.status === "UNRESOLVED");
  }, [list.data, filter]);

  const openEdit = (r: MatchDateOverrideItem) => {
    setEditing(r);
    setTime(toLocalInput(r.overrideTime ?? r.futureTime));
    setNote(r.note ?? "");
    setError("");
  };

  const columns: ConsoleColumn<MatchDateOverrideItem>[] = [
    { key: "status", header: "状態", cell: (r) => <StatusBadge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</StatusBadge> },
    { key: "round", header: "節", align: "right", mono: true, cell: (r) => r.roundNo ?? "-" },
    { key: "card", header: "カード", wrap: true, cell: (r) => `${r.home ?? "?"} vs ${r.away ?? "?"}` },
    { key: "mid", header: "試合ID", mono: true, cell: (r) => r.matchId ?? "（無し）" },
    { key: "rec", header: "取り直した日（record_time）", mono: true, cell: (r) => r.lastRecordTime ?? "-" },
    { key: "future", header: "試合予定日時", mono: true, cell: (r) => r.futureTime ?? "-" },
    { key: "override", header: "手動の試合日時", mono: true, cell: (r) => r.overrideTime ?? "-" },
    {
      key: "op",
      header: "操作",
      cell: (r) => (
        <div className="flex gap-1">
          <ConsoleButton size="sm" variant="primary" onClick={() => openEdit(r)}>
            <CalendarClock className="h-3.5 w-3.5" />
            日時を入れる
          </ConsoleButton>
          {r.status === "OVERRIDE" && (
            <ConsoleButton size="sm" variant="ghost" onClick={() => remove.mutate(r.matchKey)} loading={remove.isPending}>
              解除
            </ConsoleButton>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <ConsoleToolbar
        title="試合日時補正"
        info="手動取得の行しか無く、試合予定マスタと紐づかない試合の試合日時"
        description={
          <>
            ランキング・順位表は、試合の日付を<b>「ここで入れた日時 → 試合予定マスタ → リアルタイムの記録時間」</b>で決めます。
            手動取得（終了済データ取得の取り直し）の記録時間は取り直した日なので使いません。
            <b>未解決</b>の試合は日付が分からず集計に入らないので、試合日時を入れてください（同じカードの試合予定から選べます）。
          </>
        }
      >
        <ConsoleField label="国・リーグ">
          <ConsoleSelect value={leagueKey} onChange={(e) => setLeagueKey(e.target.value)} data-testid="select-league">
            <option value="">選んでください</option>
            {(leagues.data ?? []).map((l) => (
              <option key={`${l.country}|${l.league}`} value={`${l.country}|${l.league}`}>
                {l.country} / {l.league}
              </option>
            ))}
          </ConsoleSelect>
        </ConsoleField>
        <ConsoleField label="表示">
          <ConsoleSelect value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            <option value="UNRESOLVED">未解決だけ</option>
            <option value="ALL">手動取得だけの試合すべて</option>
          </ConsoleSelect>
        </ConsoleField>
        <ConsoleButton onClick={() => void list.refetch()} loading={list.isFetching} disabled={!country}>
          <RefreshCw className="h-3.5 w-3.5" />
          再取得
        </ConsoleButton>
      </ConsoleToolbar>

      {message && <ConsoleNotice tone="ok" title={message} onClose={() => setMessage("")} />}
      {error && !editing && <ConsoleNotice tone="ng" title={error} onClose={() => setError("")} />}

      {country && (
        <StatChips
          loading={list.isLoading}
          items={[
            { label: "未解決", value: list.data?.unresolved ?? 0, tone: (list.data?.unresolved ?? 0) > 0 ? "ng" : "default" },
            { label: "試合予定マスタで決まる", value: list.data?.future ?? 0, tone: "ok" },
            { label: "手動設定", value: list.data?.override ?? 0, tone: "info" },
          ]}
        />
      )}

      <ConsoleTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.matchKey}
        loading={list.isLoading}
        error={list.error ? (list.error as Error).message : undefined}
        emptyText={!country ? "国・リーグを選んでください" : filter === "UNRESOLVED" ? "未解決の試合はありません" : "手動取得だけの試合はありません"}
        maxHeight="calc(100vh - 320px)"
      />

      <ConsoleModal
        open={!!editing}
        title="試合日時を入れる"
        description={editing ? `${editing.dataCategory ?? ""}　${editing.home ?? "?"} vs ${editing.away ?? "?"}（試合ID: ${editing.matchId ?? "無し"}）` : undefined}
        onClose={() => setEditing(null)}
        busy={save.isPending}
        width={640}
        footer={
          <>
            <ConsoleButton variant="ghost" onClick={() => setEditing(null)}>
              キャンセル
            </ConsoleButton>
            <ConsoleButton variant="primary" onClick={() => save.mutate()} loading={save.isPending} disabled={!time}>
              保存
            </ConsoleButton>
          </>
        }
      >
        <div className="grid gap-3">
          {error && <ConsoleNotice tone="ng" title={error} />}
          <ConsoleField label="試合日時（日本時間）" hint="キックオフの日時。シーズン・節の判定に使います">
            <ConsoleInput type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} data-testid="input-match-time" />
          </ConsoleField>
          <ConsoleField label="メモ（任意）">
            <ConsoleInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="例: Flashscore で確認" />
          </ConsoleField>
          <div>
            <div className="mb-1 text-[11px] font-bold text-gray-500">候補（同じカードの試合予定。押すと日時が入ります）</div>
            {candidates.isLoading ? (
              <div className="text-xs text-gray-400">読込中...</div>
            ) : (candidates.data ?? []).length === 0 ? (
              <div className="text-xs text-gray-400">試合予定マスタに同じカードの予定がありません</div>
            ) : (
              <div className="grid gap-1">
                {(candidates.data ?? []).map((c, i) => (
                  <button
                    key={`${c.time}-${i}`}
                    type="button"
                    onClick={() => setTime(toLocalInput(c.time))}
                    className="flex items-center justify-between rounded-md border border-gray-200 px-2 py-1 text-left text-xs hover:bg-gray-50"
                  >
                    <span className="font-mono">{c.time ?? "-"}</span>
                    <span className="truncate pl-2 text-gray-500">
                      {c.category ?? ""}（試合ID: {c.mid ?? "無し"}）
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </ConsoleModal>
    </div>
  );
}
