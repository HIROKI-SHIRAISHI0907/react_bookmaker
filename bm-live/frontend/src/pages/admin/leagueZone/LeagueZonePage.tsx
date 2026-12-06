// 順位の圏の設定  /admin/league-zone（2026-12-04 追加）
//  GET / POST /v1/api/admin/league-zone（league_zone_master）
//  リーグごとに「優勝・昇格」「昇格プレーオフ」「降格プレーオフ」「降格」の順位の範囲（何位〜何位）を入れる
//  （2026-12-06 変更: チーム数 → 範囲。圏どうしは連続していなくてよい。1 つの順位だけなら同じ数字を 2 つ）。
//  使わない圏は空欄（例: 1 部は昇格プレーオフなし）。試合予定のアイコン（降格圏・残留争い・6ポイントマッチ など）に使う。
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, RotateCcw, Save } from "lucide-react";
import { fetchLeagueZones, saveLeagueZones, type LeagueZoneEntity, type LeagueZoneItem } from "../../../api/leagueZone/leagueZone";
import {
  ConsoleButton,
  ConsoleCellInput,
  ConsoleCheck,
  ConsoleField,
  ConsoleInput,
  ConsoleNotice,
  ConsoleSelect,
  ConsoleTable,
  ConsoleToolbar,
  StatChips,
  StatusBadge,
  type ConsoleColumn,
} from "../../../api/commonAdminDesign";

type Field = "topFrom" | "topTo" | "topPoFrom" | "topPoTo" | "bottomPoFrom" | "bottomPoTo" | "bottomFrom" | "bottomTo";
const FIELDS: Field[] = ["topFrom", "topTo", "topPoFrom", "topPoTo", "bottomPoFrom", "bottomPoTo", "bottomFrom", "bottomTo"];

/** 圏（始まり・終わりの項目と表示） */
type Zone = { from: Field; to: Field; label: (r: LeagueZoneEntity) => string; cls: string };
const ZONES: Zone[] = [
  { from: "topFrom", to: "topTo", label: (r) => topLabel(r), cls: "bg-emerald-50 text-emerald-700" },
  { from: "topPoFrom", to: "topPoTo", label: () => "昇格PO", cls: "bg-sky-50 text-sky-700" },
  { from: "bottomPoFrom", to: "bottomPoTo", label: () => "降格PO", cls: "bg-amber-50 text-amber-700" },
  { from: "bottomFrom", to: "bottomTo", label: () => "降格", cls: "bg-rose-50 text-rose-700" },
];

type Row = LeagueZoneEntity & { key: string; input: Record<Field, string> };

const keyOf = (c: string, l: string) => `${c}||${l}`;
const orig = (r: LeagueZoneEntity, f: Field) => (r[f] == null ? "" : String(r[f]));

/** 入力 → 値（空・0 は null、不正は undefined） */
function parse(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d+$/.test(t)) return undefined;
  const n = Number(t);
  if (n > 99) return undefined;
  return n === 0 ? null : n;
}

const isDirty = (r: Row) => FIELDS.some((f) => r.input[f].trim() !== orig(r, f));
const isSet = (r: Row) => FIELDS.some((f) => r.input[f].trim() !== "");
const topLabel = (r: LeagueZoneEntity) => (r.leagueLevel === 1 ? "優勝" : r.leagueLevel == null ? "優勝・昇格" : "昇格");

function toRows(items: LeagueZoneEntity[]): Row[] {
  return items.map((e) => ({
    ...e,
    key: keyOf(e.country, e.league),
    input: Object.fromEntries(FIELDS.map((f) => [f, orig(e, f)])) as Record<Field, string>,
  }));
}

/** 入力チェック（エラーの文言。無ければ空）。サーバーと同じ: 両方入れるか両方空・1〜99・始まり ≦ 終わり・チーム数以下・重ならない */
function validate(r: Row): string[] {
  const errs: string[] = [];
  const done: Array<{ name: string; from: number; to: number }> = [];
  const label = `${r.country} / ${r.league}`;
  for (const z of ZONES) {
    const name = z.label(r);
    const from = parse(r.input[z.from]);
    const to = parse(r.input[z.to]);
    if (from === undefined || to === undefined) {
      errs.push(`${label}: ${name}の順位は 1〜99 の整数で入力してください`);
      continue;
    }
    if (from == null && to == null) continue;
    if (from == null || to == null) {
      errs.push(`${label}: ${name}は始まりと終わりの両方を入れてください（1 つの順位だけなら同じ数字）`);
      continue;
    }
    if (from > to) {
      errs.push(`${label}: ${name}の始まり（${from}位）が終わり（${to}位）より後ろです`);
      continue;
    }
    if (r.teamCount > 0 && to > r.teamCount) {
      errs.push(`${label}: ${name}の終わり（${to}位）がチーム数（${r.teamCount}）を超えています`);
      continue;
    }
    for (const d of done) {
      if (from <= d.to && d.from <= to) errs.push(`${label}: ${name}（${from}〜${to}位）と${d.name}（${d.from}〜${d.to}位）の範囲が重なっています`);
    }
    done.push({ name, from, to });
  }
  return errs;
}

/** 入力中の値で、順位のどこが何の圏かを順位の順に並べる（例: 1-2位 昇格 / 3-6位 昇格PO / 17位 降格PO / 18-20位 降格） */
function ZonePreview({ r }: { r: Row }) {
  const parts = ZONES.map((z) => ({ label: z.label(r), from: parse(r.input[z.from]), to: parse(r.input[z.to]), cls: z.cls }))
    .filter((p): p is { label: string; from: number; to: number; cls: string } => typeof p.from === "number" && typeof p.to === "number" && p.from <= p.to)
    .sort((a, b) => a.from - b.from);
  if (parts.length === 0) return <span className="text-gray-400">-</span>;
  return (
    <span className="inline-flex flex-wrap gap-1 text-[11px]">
      {parts.map((p) => (
        <span key={p.label} className={`rounded px-1.5 py-0.5 ${p.cls}`}>
          {p.from === p.to ? `${p.from}位` : `${p.from}〜${p.to}位`} {p.label}
        </span>
      ))}
    </span>
  );
}

export default function LeagueZonePage() {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<Row[]>([]);
  const [country, setCountry] = useState("");
  const [league, setLeague] = useState("");
  const [unsetOnly, setUnsetOnly] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  const q = useQuery({ queryKey: ["admin-league-zone"], queryFn: fetchLeagueZones });
  useEffect(() => {
    if (q.data) setRows(toRows(q.data));
  }, [q.data]);

  const mutation = useMutation({
    mutationFn: saveLeagueZones,
    onSuccess: (items) => {
      setErrors([]);
      setMessage("保存しました");
      queryClient.setQueryData(["admin-league-zone"], items);
    },
    onError: (err: unknown) => {
      setMessage("");
      setErrors((err instanceof Error ? err.message : "保存中にエラーが発生しました").split("\n"));
    },
  });

  const countries = useMemo(() => Array.from(new Set(rows.map((r) => r.country))).sort((a, b) => a.localeCompare(b, "ja")), [rows]);
  const filtered = useMemo(() => {
    const lk = league.trim().toLowerCase();
    return rows.filter((r) => (!country || r.country === country) && (!lk || r.league.toLowerCase().includes(lk)) && (!unsetOnly || !isSet(r)));
  }, [rows, country, league, unsetOnly]);
  const counts = useMemo(() => ({ set: rows.filter(isSet).length, dirty: rows.filter(isDirty).length }), [rows]);

  const setInput = (key: string, f: Field, value: string) => {
    setMessage("");
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, input: { ...r.input, [f]: value } } : r)));
  };
  const resetAll = () => {
    setMessage("");
    setErrors([]);
    setRows((prev) => toRows(prev));
  };

  const handleSave = () => {
    setMessage("");
    const changed = rows.filter(isDirty);
    if (changed.length === 0) {
      setErrors(["変更がありません"]);
      return;
    }
    const errs: string[] = [];
    const items: LeagueZoneItem[] = [];
    changed.forEach((r) => {
      const e = validate(r);
      if (e.length > 0) {
        errs.push(...e);
        return;
      }
      const v = Object.fromEntries(FIELDS.map((f) => [f, parse(r.input[f]) ?? null])) as Record<Field, number | null>;
      items.push({ country: r.country, league: r.league, ...v });
    });
    if (errs.length > 0) {
      setErrors(errs);
      return;
    }
    setErrors([]);
    mutation.mutate(items);
  };

  const numInput = (r: Row, f: Field, placeholder: string) => {
    const invalid = parse(r.input[f]) === undefined;
    return (
      <ConsoleCellInput
        value={r.input[f]}
        inputMode="numeric"
        dirty={r.input[f].trim() !== orig(r, f)}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setInput(r.key, f, e.target.value)}
        className={`!min-w-[40px] w-11 text-right font-mono tabular-nums ${invalid ? "!border-red-400 !bg-red-50" : ""}`}
      />
    );
  };
  /** 圏の範囲（始まり〜終わり） */
  const rangeCell = (z: Zone) => (r: Row) => (
    <span className="inline-flex items-center gap-1">
      {numInput(r, z.from, "から")}
      <span className="text-gray-400">〜</span>
      {numInput(r, z.to, "まで")}
      <span className="text-[11px] text-gray-500">位</span>
    </span>
  );

  const columns: ConsoleColumn<Row>[] = [
    { key: "country", header: "国", cell: (r) => r.country },
    {
      key: "league",
      header: "リーグ",
      cell: (r) => (
        <span>
          <span className="font-bold">{r.league}</span>
          <span className="ml-1 text-[11px] text-gray-500">{r.leagueLevel == null ? "（レベル未設定）" : `（${r.leagueLevel}部）`}</span>
        </span>
      ),
    },
    { key: "teams", header: "チーム数", align: "right", mono: true, cell: (r) => r.teamCount },
    { key: "top", header: "優勝・昇格", className: "py-1", cell: rangeCell(ZONES[0]) },
    { key: "topPo", header: "昇格PO", className: "py-1", cell: rangeCell(ZONES[1]) },
    { key: "bottomPo", header: "降格PO", className: "py-1", cell: rangeCell(ZONES[2]) },
    { key: "bottom", header: "降格", className: "py-1", cell: rangeCell(ZONES[3]) },
    { key: "preview", header: "順位の圏", wrap: true, cell: (r) => <ZonePreview r={r} /> },
    {
      key: "state",
      header: "状態",
      cell: (r) => (isDirty(r) ? <StatusBadge tone="info">変更あり</StatusBadge> : isSet(r) ? <StatusBadge tone="ok">設定済</StatusBadge> : <StatusBadge tone="warn">未設定</StatusBadge>),
    },
    {
      key: "updated",
      header: "最終更新",
      cell: (r) => (
        <span className="text-[11px] text-gray-500">
          {r.updateTime ?? "-"}
          {r.updateId ? `（${r.updateId}）` : ""}
        </span>
      ),
    },
  ];

  return (
    <div>
      <ConsoleToolbar
        title="順位の圏の設定"
        info="優勝・昇格 / 昇格PO / 降格PO / 降格 の順位の範囲（league_zone_master）"
        description={
          <>
            リーグごとに、圏ごとの<b>順位の範囲（何位〜何位）</b>を入れます。「優勝・昇格」（1 部は優勝、2 部以下は自動昇格）・「昇格プレーオフ」・「降格プレーオフ・入れ替え戦」・「降格」。
            圏どうしは連続していなくて大丈夫です（どの圏にも入らない順位があってよい）。1 つの順位だけなら同じ数字を 2 つ（例: 16〜16）。
            使わない圏は空欄（例: 1 部は昇格プレーオフなし）。試合予定のアイコン（降格圏・残留争い・6ポイントマッチ・優勝争い など）に使います。
          </>
        }
      >
        <ConsoleButton onClick={() => void q.refetch()} loading={q.isFetching && !q.isLoading}>
          {!(q.isFetching && !q.isLoading) && <RefreshCw className="h-3.5 w-3.5" />}
          再取得
        </ConsoleButton>
        <ConsoleButton onClick={resetAll} disabled={counts.dirty === 0}>
          <RotateCcw className="h-3.5 w-3.5" />
          変更を戻す
        </ConsoleButton>
        <ConsoleButton variant="primary" onClick={handleSave} disabled={q.isLoading || q.isError || counts.dirty === 0} loading={mutation.isPending}>
          {!mutation.isPending && <Save className="h-3.5 w-3.5" />}
          {mutation.isPending ? "保存中…" : `保存${counts.dirty > 0 ? `（${counts.dirty}件）` : ""}`}
        </ConsoleButton>
      </ConsoleToolbar>

      {message && <ConsoleNotice tone="ok" title={message} onClose={() => setMessage("")} />}
      {errors.length > 0 && (
        <ConsoleNotice tone="ng" title="入力エラー" onClose={() => setErrors([])}>
          {errors.map((m) => `・${m}`).join("\n")}
        </ConsoleNotice>
      )}
      <ConsoleNotice tone="info" title="リーグレベルについて">
        「優勝」か「昇格」かは、リーグレベル情報反映設定の値（1 = 1 部）で決めます。リーグレベルが未設定のリーグは「優勝・昇格」と表示します。
      </ConsoleNotice>

      <div className="flex flex-wrap items-end gap-2">
        <StatChips
          loading={q.isLoading}
          items={[
            { label: "リーグ", value: rows.length },
            { label: "表示中", value: filtered.length },
            { label: "設定済", value: counts.set, tone: "ok" },
            { label: "未設定", value: rows.length - counts.set, tone: rows.length - counts.set > 0 ? "warn" : "default" },
            { label: "変更あり", value: counts.dirty, tone: counts.dirty > 0 ? "info" : "default" },
          ]}
        />
        <div className="mb-2.5 ml-auto flex flex-wrap items-end gap-2">
          <ConsoleField label="国">
            <ConsoleSelect value={country} onChange={(e) => setCountry(e.target.value)} className="w-44">
              <option value="">すべて</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </ConsoleSelect>
          </ConsoleField>
          <ConsoleField label="リーグで絞り込み">
            <ConsoleInput value={league} onChange={(e) => setLeague(e.target.value)} placeholder="例: 2部" className="w-44" />
          </ConsoleField>
          <ConsoleCheck checked={unsetOnly} onChange={setUnsetOnly}>
            未設定だけ
          </ConsoleCheck>
        </div>
      </div>

      <ConsoleTable
        columns={columns}
        rows={filtered}
        rowKey={(r) => r.key}
        loading={q.isLoading}
        error={q.isError ? (q.error instanceof Error ? q.error.message : "取得に失敗しました") : undefined}
        emptyText="データがありません"
        plain
        rowClassName={(r) => (isDirty(r) ? "bg-amber-50/50" : "")}
        maxHeight="calc(100vh - 320px)"
      />
    </div>
  );
}
