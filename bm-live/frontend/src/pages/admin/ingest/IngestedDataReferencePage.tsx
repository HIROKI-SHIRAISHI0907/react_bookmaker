import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, ExternalLink, Play, Search } from "lucide-react";
import { Link } from "react-router-dom";
import {
  ConsoleButton,
  ConsoleCheck,
  ConsoleColumn,
  ConsoleDrawer,
  ConsoleField,
  ConsoleInput,
  ConsoleNotice,
  ConsolePanel,
  ConsoleSelect,
  ConsoleTable,
  ConsoleToolbar,
  DetailRow,
  StatChips,
  StatusBadge,
  fmtNum,
} from "../../../api/commonAdminDesign";
import type { BadgeTone } from "../../../api/commonAdminDesign";

/** =========================
 * Types
 * ========================= */
type FinGettingRequest = {
  matches: Array<{
    matchDate: string; // YYYY-MM-DD
    matchId: string;
    matchUrl?: string;
    /** 終了済データを取るか（false なら B008 終了済データ取得の入力に入れない。2026-11 追加） */
    needFinished: boolean;
    /** 統計詳細データを取るか（false なら試合詳細スクレイピングの入力に入れない。2026-11 追加） */
    needDetail: boolean;
  }>;
};

type ExecTaskResponse = {
  returnCd?: string;
  taskArn?: string;
  message?: string;
};

type ApiResponse = {
  from?: string | null;
  to?: string | null;
  total: number;
  rows: IngestedRowDTO[];
};

type IngestedRowDTO = {
  seq: string;
  table: "FUTURE_MASTER" | "DATA";
  future?: FutureMasterRowDTO | null;
  data?: DataRowDTO | null;
  matchKey?: string | null;
  futureExists?: boolean | null;
  hasFinishedData?: boolean | null;
  /** 統計詳細データがそろっているか（必ずあるはずの 5 データがすべてある。2026-11-18 変更） */
  hasDetailData?: boolean | null;
  /** 統計詳細データ 9 データのうち、データがある数（2026-11-18 追加） */
  detailTableCount?: number | null;
  /** 統計詳細データの全データ数（9） */
  detailTableTotal?: number | null;
  /** 統計詳細データで、データが無いもの（日本語名） */
  detailMissingTables?: string[] | null;
  /** 統計詳細データで、このリーグでは提供されていないもの（分母から外した。2026-11-22 追加） */
  detailUnavailableTables?: string[] | null;
  /** 取れていないデータがあるが、取り直しの期間（試合から 7 日）を過ぎた = 取得終了（2026-11-22 追加） */
  detailRetryExpired?: boolean | null;
  /** 終了済データ取得の依頼状況（依頼していない試合は null。2026-12-03 追加） */
  finishedFetch?: FetchStatusDTO | null;
  /** 統計詳細データ取得の依頼状況（依頼していない試合は null。2026-12-03 追加） */
  detailFetch?: FetchStatusDTO | null;
};

/** 取得依頼の状況（2026-12-03 追加） */
type FetchStatusDTO = {
  /** QUEUED 依頼中 / RUNNING 取得中 / DONE 取得済 / NG 取れず */
  status?: "QUEUED" | "RUNNING" | "DONE" | "NG" | null;
  requestTime?: string | null;
  pickupTime?: string | null;
  doneTime?: string | null;
  jsonKey?: string | null;
  /** 依頼したもの（A012 = 画面から、B012 = 毎日 0:10 の B012 が自動で。2026-12-08 追加） */
  requestedBy?: string | null;
};

/** 自動での依頼か（B012 が前日〜7 日前の足りない試合を毎日 JSON に入れる） */
function isAutoRequest(f: FetchStatusDTO) {
  return (f.requestedBy ?? "").trim() === "B012";
}

const FETCH_STATUS_VIEW: Record<string, { label: string; tone: BadgeTone; note: string }> = {
  QUEUED: { label: "依頼中", tone: "neutral", note: "取得の JSON に入りました（スクレイパーが読むのを待っています）" },
  RUNNING: { label: "取得中", tone: "info", note: "JSON が読まれました（データが入るのを待っています）" },
  DONE: { label: "取得済", tone: "ok", note: "データが入りました" },
  NG: { label: "取れず", tone: "ng", note: "JSON が読まれてから 24 時間たってもデータが入りません（もう一度取得できます）" },
};

/** 取得状況の説明（バッジの title） */
function fetchStatusTitle(kindLabel: string, f: FetchStatusDTO) {
  const v = FETCH_STATUS_VIEW[f.status ?? ""];
  return [
    `${kindLabel}: ${v ? `${v.label} … ${v.note}` : f.status ?? "-"}`,
    isAutoRequest(f) ? "自動（毎日 0:10 の B012 が前日〜7 日前の足りない試合を依頼）" : "画面から依頼",
    f.requestTime ? `依頼 ${f.requestTime}` : "",
    f.pickupTime ? `読まれた ${f.pickupTime}` : "",
    f.doneTime ? `${f.status === "NG" ? "取れず" : "取得済"} ${f.doneTime}` : "",
    f.jsonKey ? `JSON ${f.jsonKey}` : f.status === "QUEUED" ? "JSON 既に処理待ちの JSON にありました" : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** 取得状況のバッジ 1 つ（依頼していなければ出さない） */
function FetchStatusBadge({ kindLabel, f }: { kindLabel: string; f?: FetchStatusDTO | null }) {
  if (!f?.status) return null;
  const v = FETCH_STATUS_VIEW[f.status] ?? { label: f.status, tone: "neutral" as BadgeTone, note: "" };
  return (
    <span title={fetchStatusTitle(kindLabel, f)} className="whitespace-nowrap">
      <StatusBadge tone={v.tone}>
        {kindLabel ? `${kindLabel} ${v.label}` : v.label}
        {isAutoRequest(f) ? "（自動）" : ""}
      </StatusBadge>
    </span>
  );
}

/** 取得状況の列（終了済・統計詳細。どちらも依頼していなければ「-」） */
function FetchStatusCell({ row }: { row: IngestedRowDTO }) {
  if (!row.finishedFetch?.status && !row.detailFetch?.status) return <span className="text-gray-300">-</span>;
  return (
    <div className="flex flex-col items-start gap-0.5">
      <FetchStatusBadge kindLabel="終了済" f={row.finishedFetch} />
      <FetchStatusBadge kindLabel="統計詳細" f={row.detailFetch} />
    </div>
  );
}

/**
 * 統計詳細データの「n/m」バッジ。m = その試合で取れるはずの数（2026-11-22 変更: リーグで提供されていないデータ・
 * 無くても正常なゴール 0-0・欠場者なしは m に入れない）。n = m なら緑、必要な分はある = 青、足りない = 黄、何も無い = 黄「なし」
 */
function DetailCountBadge({ row, long = false }: { row: IngestedRowDTO; long?: boolean }) {
  const count = row.detailTableCount ?? 0;
  const total = row.detailTableTotal ?? 9;
  const missing = row.detailMissingTables ?? [];
  const unavailable = row.detailUnavailableTables ?? [];
  const title = [
    missing.length ? `取れていないデータ（取り直す余地あり）: ${missing.join("・")}` : `取れるはずのデータ ${total} 件すべてあり`,
    unavailable.length ? `このリーグでは提供なし（数えない）: ${unavailable.join("・")}` : "",
    row.detailRetryExpired ? "取得終了: 試合から 7 日の自動の取り直しを過ぎました（Flashscore に出なかったデータ。これ以上取りません）" : "",
  ]
    .filter(Boolean)
    .join("\n");
  const prefix = long ? "統計詳細データ " : "";
  if (count === 0) {
    return (
      <span title={title}>
        <StatusBadge tone="warn">{prefix}なし</StatusBadge>
      </span>
    );
  }
  // 2026-11-22: 取り直しの期間を過ぎたもの（取得終了）は灰色
  const tone = count >= total ? "ok" : row.detailRetryExpired ? "neutral" : row.hasDetailData ? "info" : "warn";
  return (
    <span title={title}>
      <StatusBadge tone={tone}>
        {prefix}
        {count}/{total}
      </StatusBadge>
    </span>
  );
}

type FutureMasterRowDTO = {
  gameTeamCategory?: string | null;
  futureTime?: string | null;
  homeTeamName?: string | null;
  awayTeamName?: string | null;
  gameLink?: string | null;
};

type DataRowDTO = {
  dataCategory?: string | null;
  sameMatchDataCount?: number | null;
  homeTeamName?: string | null;
  awayTeamName?: string | null;
  gameId?: string | null;
  gameLink?: string | null;
};

/** =========================
 * Utils
 * ========================= */
async function fetchJsonStrict<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: "GET",
    signal,
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status} ${res.statusText}${text ? `: ${text}` : ""}`);
  }

  return (await res.json()) as T;
}

async function postFinGettingJson(req: FinGettingRequest, signal?: AbortSignal): Promise<ExecTaskResponse> {
  const res = await fetch("/v1/api/admin/fin-getting-json", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(req),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status} ${res.statusText}${text ? `: ${text}` : ""}`);
  }

  return (await res.json()) as ExecTaskResponse;
}

function fmtJstFixed(iso: string | null | undefined, withSeconds = false) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);

  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: withSeconds ? "2-digit" : undefined,
  }).format(d);
}

function safeText(v: unknown) {
  return typeof v === "string" ? v : "";
}

function extractMidFromUrl(url: string | null | undefined): string | null {
  const s = (url ?? "").trim();
  if (!s) return null;
  const m = s.match(/[?&]mid=([A-Za-z0-9]+)/);
  return m?.[1] ?? null;
}

function isoToJstDateKey(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;

  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);

  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const dd = parts.find((p) => p.type === "day")?.value;

  if (!y || !m || !dd) return null;
  return `${y}-${m}-${dd}`;
}

function getRowHome(row: IngestedRowDTO) {
  return safeText(row.data?.homeTeamName) || safeText(row.future?.homeTeamName) || "-";
}

function getRowAway(row: IngestedRowDTO) {
  return safeText(row.data?.awayTeamName) || safeText(row.future?.awayTeamName) || "-";
}

function getRowCategory(row: IngestedRowDTO) {
  return safeText(row.data?.dataCategory) || safeText(row.future?.gameTeamCategory) || "-";
}

function getRowGameLink(row: IngestedRowDTO) {
  return safeText(row.data?.gameLink) || safeText(row.future?.gameLink) || "";
}

function getRowFutureTime(row: IngestedRowDTO) {
  return safeText(row.future?.futureTime) || "";
}

/** 取るデータ（2026-11 追加: 終了済データ・統計詳細データでボタンを分けた） */
type FetchKind = "finished" | "detail";
const FETCH_KIND_LABEL: Record<FetchKind, string> = { finished: "終了済データ", detail: "統計詳細データ" };

/**
 * 取得のリクエストを作る（POST /v1/api/admin/fin-getting-json）。
 * 2026-11 変更: ボタンごとに取るデータを分けた。
 *   - finished: 終了済データが「なし」の試合だけ needFinished=true（B008 → fin_getting_data の JSON）
 *   - detail  : 統計詳細データが「なし」の試合だけ needDetail=true（b016_game_detail_path_<連番>.json）
 *   もう「あり」の試合は入れない。
 * 2026-12-09: もう依頼してある試合（取得状況が「依頼中」「取得中」。自動〈B012〉・画面のどちらの依頼でも）も入れない。
 *   「取得済」「取れず」は、まだ「なし」なら入れる（取り直し）。
 */
function isFetchInFlight(row: IngestedRowDTO, kind: FetchKind): boolean {
  const f = kind === "finished" ? row.finishedFetch : row.detailFetch;
  return f?.status === "QUEUED" || f?.status === "RUNNING";
}

function buildFinGettingRequestFromRows(rows: IngestedRowDTO[], kind: FetchKind): FinGettingRequest {
  type Group = {
    matchDate: string | null;
    matchId: string | null;
    matchUrl: string | null;
    hasFinished: boolean;
    hasDetail: boolean;
    inFlight: boolean;
  };

  const grouped = new Map<string, Group>();

  for (const row of rows) {
    const gameLink = getRowGameLink(row) || null;
    const futureTime = getRowFutureTime(row) || null;

    const matchDate = futureTime ? isoToJstDateKey(futureTime) : null;
    const matchId = (row.matchKey ?? "").trim() || extractMidFromUrl(gameLink) || (row.data?.gameId ?? "").trim() || null;

    const groupKey = matchId || extractMidFromUrl(gameLink) || `${row.table}:${row.seq}`;

    const existing = grouped.get(groupKey);
    if (!existing) {
      grouped.set(groupKey, {
        matchDate,
        matchId,
        matchUrl: gameLink,
        hasFinished: Boolean(row.hasFinishedData),
        hasDetail: Boolean(row.hasDetailData),
        inFlight: isFetchInFlight(row, kind),
      });
      continue;
    }
    if (isFetchInFlight(row, kind)) existing.inFlight = true;

    if (!existing.matchDate && matchDate) existing.matchDate = matchDate;
    if (!existing.matchId && matchId) existing.matchId = matchId;
    if (!existing.matchUrl && gameLink) existing.matchUrl = gameLink;
    if (row.hasFinishedData) existing.hasFinished = true;
    if (row.hasDetailData) existing.hasDetail = true;
  }

  const matches: FinGettingRequest["matches"] = [];

  for (const [, g] of grouped) {
    if (!g.matchDate || !g.matchId) continue;
    // 2026-12-09: もう依頼してある（依頼中・取得中）試合は入れない
    if (g.inFlight) continue;

    const needFinished = kind === "finished" && !g.hasFinished;
    const needDetail = kind === "detail" && !g.hasDetail;
    if (!needFinished && !needDetail) continue;

    const row: FinGettingRequest["matches"][number] = {
      matchDate: g.matchDate,
      matchId: g.matchId,
      needFinished,
      needDetail,
    };

    if (g.matchUrl) {
      row.matchUrl = g.matchUrl;
    }

    matches.push(row);
  }

  matches.sort((a, b) => (a.matchDate + a.matchId).localeCompare(b.matchDate + b.matchId));
  return { matches };
}

/** 詳細パネルの URL 表示（別タブで開く。空なら「-」） */
function LinkText({ href }: { href?: string | null }) {
  const u = (href ?? "").trim();
  if (!u) return <span className="text-gray-400">-</span>;
  return (
    <a href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all font-mono text-[12px] text-indigo-600 hover:underline">
      {u}
      <ExternalLink className="h-3 w-3 shrink-0" />
    </a>
  );
}

/** 「無いもの」で絞る条件（2026-11 追加） */
type MissingFilter = { future: boolean; finished: boolean; detail: boolean };
const NO_MISSING_FILTER: MissingFilter = { future: false, finished: false, detail: false };

/** 選んだ「無いもの」の条件を検索 API のパラメータにする（何も選ばなければ付けない＝全件） */
function setMissingParams(params: URLSearchParams, m: MissingFilter) {
  if (m.future) params.set("missingFuture", "true");
  if (m.finished) params.set("missingFinished", "true");
  if (m.detail) params.set("missingDetail", "true");
}

/** =========================
 * Page
 * ========================= */
export default function IngestedDataReferenceAdminPage() {
  const [countryInput, setCountryInput] = useState("日本");
  // 「無いもの」で絞る条件（2026-11 変更: 未来・終了済・統計詳細を別々に選べる。選んだもののいずれかが無いもの）
  const [missingInput, setMissingInput] = useState<MissingFilter>(NO_MISSING_FILTER);

  const [country, setCountry] = useState("日本");
  const [missing, setMissing] = useState<MissingFilter>(NO_MISSING_FILTER);

  const [offset, setOffset] = useState(0);
  const [pageSize, setPageSize] = useState(100);
  const [searchVersion, setSearchVersion] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<ApiResponse | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<string | null>(null);

  const [execLoading, setExecLoading] = useState(false);
  /** 実行中・直近に実行したデータ（ボタンの表示とお知らせの文言用） */
  const [execKind, setExecKind] = useState<FetchKind>("finished");
  const [bulkKind, setBulkKind] = useState<FetchKind>("finished");
  const [execError, setExecError] = useState<string | null>(null);
  const [execResult, setExecResult] = useState<ExecTaskResponse | null>(null);

  // --- bulk (all pages) B008 execution ---
  const BULK_CHUNK_SIZE = 300;
  const BULK_CHUNK_DELAY_MS = 3000;

  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [bulkResults, setBulkResults] = useState<Array<{ batch: number; size: number; ok: boolean; detail: string }>>([]);

  // 詳細（右から出るパネル）
  const [detailRow, setDetailRow] = useState<IngestedRowDTO | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const apiUrl = useMemo(() => {
    const params = new URLSearchParams();

    if (country.trim()) {
      params.set("country", country.trim());
    }

    setMissingParams(params, missing);
    params.set("limit", String(pageSize));
    params.set("offset", String(offset));

    return `/v1/api/admin/ingested?${params.toString()}`;
  }, [country, missing, pageSize, offset]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const doFetch = async () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setLoading(true);
    setError(null);

    try {
      const res = await fetchJsonStrict<ApiResponse>(apiUrl, ac.signal);
      setResponse(res);
      setLastFetchedAt(new Date().toISOString());
    } catch (e: any) {
      if (e?.name === "AbortError") return;
      setError(e?.message ?? String(e));
      setResponse(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void doFetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiUrl, searchVersion]);

  const rows = response?.rows ?? [];
  const total = response?.total ?? 0;

  const stats = useMemo(() => {
    const dataCount = rows.filter((r) => r.table === "DATA").length;
    const futureCount = rows.filter((r) => r.table === "FUTURE_MASTER").length;
    const futureExistsCount = rows.filter((r) => Boolean(r.futureExists)).length;
    const finishedCount = rows.filter((r) => Boolean(r.hasFinishedData)).length;
    const detailCount = rows.filter((r) => Boolean(r.hasDetailData)).length;
    const missingEitherCount = rows.filter(
      (r) => !Boolean(r.futureExists) || !Boolean(r.hasFinishedData) || !Boolean(r.hasDetailData),
    ).length;

    return {
      dataCount,
      futureCount,
      futureExistsCount,
      finishedCount,
      detailCount,
      missingEitherCount,
      // このページで取る試合の数（試合ごと。ボタンに出す）
      finishedNeedMatches: buildFinGettingRequestFromRows(rows, "finished").matches.length,
      detailNeedMatches: buildFinGettingRequestFromRows(rows, "detail").matches.length,
    };
  }, [rows]);

  const handleSearch = () => {
    setOffset(0);
    setCountry(countryInput);
    setMissing(missingInput);
    setSearchVersion((v) => v + 1);
  };

  const runB008 = async (kind: FetchKind) => {
    setExecKind(kind);
    setExecLoading(true);
    setExecError(null);
    setExecResult(null);

    try {
      const req = buildFinGettingRequestFromRows(rows, kind);

      if (req.matches.length === 0) {
        setExecError(`${FETCH_KIND_LABEL[kind]}を取る試合が0件です（すべて「あり」・もう依頼済み（依頼中・取得中）、または試合日・試合IDが取れません）。`);
        return;
      }

      if (req.matches.length > 300) {
        setExecError(`対象が多すぎます(${req.matches.length}件)。検索条件を絞ってください。`);
        return;
      }

      const res = await postFinGettingJson(req);
      setExecResult(res);
    } catch (e: any) {
      setExecError(e?.message ?? String(e));
    } finally {
      setExecLoading(false);
    }
  };

  // 現在適用中の検索条件(country / missing)で、ページングせず全件を取得する。
  const fetchAllMatchingRows = async (): Promise<IngestedRowDTO[]> => {
    const bulkPageSize = 500; // 通信回数を減らすため、通常のページサイズより大きめに取得する
    let bulkOffset = 0;
    let bulkTotal = Infinity;
    const all: IngestedRowDTO[] = [];
    const MAX_PAGES = 200; // 無限ループ防止用の安全策

    for (let page = 0; page < MAX_PAGES && bulkOffset < bulkTotal; page++) {
      const params = new URLSearchParams();

      if (country.trim()) {
        params.set("country", country.trim());
      }

      setMissingParams(params, missing);
      params.set("limit", String(bulkPageSize));
      params.set("offset", String(bulkOffset));

      const res = await fetchJsonStrict<ApiResponse>(`/v1/api/admin/ingested?${params.toString()}`);
      bulkTotal = res.total ?? 0;
      const pageRows = res.rows ?? [];
      all.push(...pageRows);

      if (pageRows.length === 0) break;
      bulkOffset += pageRows.length;
    }

    return all;
  };

  // 2026-12-02 追加: 今の検索条件の全件から「未来データなし」の試合を、試合予定データ CSV（処理区分 1）の zip にしてダウンロードする。
  //  POST /v1/api/admin/csv/upload/future/format → future_yyyyMMddHHmmss.zip（試合予定データCSVアップロード画面でそのままアップロードできる）
  const [futureCsv, setFutureCsv] = useState<{ loading: boolean; error?: string; done?: string }>({ loading: false });
  const downloadFutureCsv = async () => {
    setFutureCsv({ loading: true });
    try {
      const allRows = await fetchAllMatchingRows();
      const rows = allRows
        .filter((r) => r.futureExists === false && r.data)
        .map((r) => ({
          matchId: (r.matchKey ?? "").trim() || extractMidFromUrl(r.data?.gameLink ?? null) || (r.data?.gameId ?? "").trim() || null,
          dataCategory: r.data?.dataCategory ?? "",
          homeTeamName: r.data?.homeTeamName ?? "",
          awayTeamName: r.data?.awayTeamName ?? "",
          gameLink: r.data?.gameLink ?? "",
        }));
      if (rows.length === 0) {
        setFutureCsv({ loading: false, error: "未来データなしの試合が0件です。" });
        return;
      }
      const res = await fetch("/v1/api/admin/csv/upload/future/format", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      const disposition = res.headers.get("content-disposition") ?? "";
      const name = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? "future_format.zip";
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      setFutureCsv({ loading: false, done: `${name}（${new Set(rows.map((x) => x.matchId ?? `${x.homeTeamName}|${x.awayTeamName}`)).size} 試合）` });
    } catch (e) {
      setFutureCsv({ loading: false, error: (e as Error).message });
    }
  };

  // 現在の検索条件に合致する全件(ページ横断)を対象にB008を一括起動する。
  // 1回のリクエストが大きくなりすぎないよう、BULK_CHUNK_SIZE件ずつに分割して順番に実行する。
  const runB008AllMatching = async (kind: FetchKind) => {
    setBulkKind(kind);
    setBulkLoading(true);
    setBulkError(null);
    setBulkResults([]);
    setBulkProgress(null);

    try {
      const allRows = await fetchAllMatchingRows();

      if (allRows.length === 0) {
        setBulkError("対象が0件です。");
        return;
      }

      const fullReq = buildFinGettingRequestFromRows(allRows, kind);

      if (fullReq.matches.length === 0) {
        setBulkError(`${FETCH_KIND_LABEL[kind]}を取る試合が0件です（すべて「あり」・もう依頼済み（依頼中・取得中）、または試合日・試合IDが取れません）。`);
        return;
      }

      const chunks: FinGettingRequest["matches"][] = [];
      for (let i = 0; i < fullReq.matches.length; i += BULK_CHUNK_SIZE) {
        chunks.push(fullReq.matches.slice(i, i + BULK_CHUNK_SIZE));
      }

      setBulkProgress({ done: 0, total: chunks.length });

      for (let i = 0; i < chunks.length; i++) {
        try {
          const res = await postFinGettingJson({ matches: chunks[i] });
          setBulkResults((prev) => [...prev, { batch: i + 1, size: chunks[i].length, ok: true, detail: JSON.stringify(res) }]);
        } catch (e: any) {
          setBulkResults((prev) => [...prev, { batch: i + 1, size: chunks[i].length, ok: false, detail: e?.message ?? String(e) }]);
        }

        setBulkProgress({ done: i + 1, total: chunks.length });

        if (i < chunks.length - 1) {
          await new Promise((r) => setTimeout(r, BULK_CHUNK_DELAY_MS));
        }
      }
    } catch (e: any) {
      setBulkError(e?.message ?? String(e));
    } finally {
      setBulkLoading(false);
    }
  };

  // 2026-12-04 追加: ラウンドが欠けているチームの一覧 CSV（未来データもリアルタイムデータも無い試合は一覧に出ないため）。
  //  GET /v1/api/admin/ingested/missing-rounds?country=&league=（国・リーグが空ならスクレイピング対象の全リーグ）
  const [missingLeague, setMissingLeague] = useState("");
  const [missingCsv, setMissingCsv] = useState<{ loading: boolean; error?: string; done?: string }>({ loading: false });
  const downloadMissingRounds = async () => {
    setMissingCsv({ loading: true });
    try {
      const params = new URLSearchParams();
      if (countryInput.trim()) params.set("country", countryInput.trim());
      if (missingLeague.trim()) params.set("league", missingLeague.trim());
      const res = await fetch(`/v1/api/admin/ingested/missing-rounds?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      const disposition = res.headers.get("content-disposition") ?? "";
      const name = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? "missing_rounds.csv";
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      const scope = countryInput.trim() ? `${countryInput.trim()}${missingLeague.trim() ? `: ${missingLeague.trim()}` : "（全リーグ）"}` : "スクレイピング対象の全リーグ";
      setMissingCsv({ loading: false, done: `${name}（${scope}）` });
    } catch (e) {
      setMissingCsv({ loading: false, error: (e as Error).message });
    }
  };

  const closeDetail = useCallback(() => setDetailRow(null), []);

  const columns: ConsoleColumn<IngestedRowDTO>[] = [
    {
      key: "match",
      header: "試合",
      wrap: true,
      className: "min-w-[260px]",
      cell: (r) => (
        <>
          <div className="font-bold">
            {getRowHome(r)} <span className="font-normal text-gray-400">vs</span> {getRowAway(r)}
          </div>
          <div className="text-[11px] text-gray-500">{getRowCategory(r)}</div>
        </>
      ),
    },
    {
      key: "futureTime",
      header: "試合予定時間",
      mono: true,
      cell: (r) => {
        const t = getRowFutureTime(r);
        return t ? fmtJstFixed(t, true) : <span className="text-gray-300">-</span>;
      },
    },
    {
      key: "future",
      header: "未来データ",
      cell: (r) => (r.futureExists ? <StatusBadge tone="ok">あり</StatusBadge> : <StatusBadge tone="ng">なし</StatusBadge>),
    },
    {
      key: "finished",
      header: "終了済データ",
      cell: (r) => (r.hasFinishedData ? <StatusBadge tone="info">あり</StatusBadge> : <StatusBadge tone="warn">なし</StatusBadge>),
    },
    {
      key: "detail",
      header: "統計詳細データ",
      cell: (r) => <DetailCountBadge row={r} />,
    },
    {
      // 2026-12-03: 終了済データ・統計詳細データの取得依頼の状況（依頼中 → 取得中 → 取得済 / 取れず）
      key: "fetchStatus",
      header: "取得状況",
      cell: (r) => <FetchStatusCell row={r} />,
    },
    {
      key: "same",
      header: "同一試合data",
      align: "right",
      cell: (r) => (r.data?.sameMatchDataCount != null ? <span className="tabular-nums">{r.data.sameMatchDataCount}</span> : <span className="text-gray-300">-</span>),
    },
    {
      key: "link",
      header: "リンク",
      cell: (r) => {
        const link = getRowGameLink(r);
        return link ? (
          <a href={link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline">
            開く <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <span className="text-gray-300">-</span>
        );
      },
    },
  ];

  const busy = loading || execLoading || bulkLoading;

  return (
    <div>
      <ConsoleToolbar title="試合予定・リアルタイムデータ突合確認参照" info="国と「未来データ・終了済データ・統計詳細データ」それぞれの「なし」で検索">
        {(["finished", "detail"] as FetchKind[]).map((kind) => {
          const label = FETCH_KIND_LABEL[kind];
          const pageRunning = execLoading && execKind === kind;
          const bulkRunning = bulkLoading && bulkKind === kind;
          const need = kind === "finished" ? stats.finishedNeedMatches : stats.detailNeedMatches;
          return (
            <span key={kind} className="inline-flex flex-wrap items-center gap-1.5">
              <ConsoleButton variant="primary" onClick={() => void runB008(kind)} disabled={busy || need === 0} loading={pageRunning}>
                {!pageRunning && <Play className="h-3 w-3" />}
                {pageRunning ? `${label}取得中…` : `${label}取得（このページ ${need}試合）`}
              </ConsoleButton>
              <ConsoleButton onClick={() => void runB008AllMatching(kind)} disabled={busy || total === 0} loading={bulkRunning}>
                {bulkRunning ? `${label} 一括実行中（${bulkProgress?.done ?? 0}/${bulkProgress?.total ?? "?"}バッチ）` : `${label}取得（全件）`}
              </ConsoleButton>
            </span>
          );
        })}
        <ConsoleButton onClick={() => void downloadFutureCsv()} disabled={busy || total === 0} loading={futureCsv.loading} title="今の検索条件の全件から「未来データなし」の試合を、試合予定データ CSV（登録）にしてダウンロード">
          {!futureCsv.loading && <Download className="h-3 w-3" />}
          試合予定CSV（未来データなし）
        </ConsoleButton>
      </ConsoleToolbar>

      <ConsolePanel
        title="ラウンドが欠けているチーム"
        info="チームごとに、リアルタイムデータが無いラウンドを CSV で出します（予定はあるのに取れていない／延期でこれから／予定も無い を分けて出します）。国は検索条件の国（空ならスクレイピング対象の全リーグ）、リーグを空にするとその国の全リーグ"
      >
        <div className="flex flex-wrap items-end gap-2">
          <ConsoleField label="リーグ（空なら全リーグ）">
            <ConsoleInput value={missingLeague} onChange={(e) => setMissingLeague(e.target.value)} placeholder="例）セリエ B" className="w-48" />
          </ConsoleField>
          <ConsoleButton onClick={() => void downloadMissingRounds()} loading={missingCsv.loading} disabled={missingCsv.loading}>
            {!missingCsv.loading && <Download className="h-3 w-3" />}
            ラウンド欠け一覧CSV（{countryInput.trim() ? `${countryInput.trim()}${missingLeague.trim() ? `: ${missingLeague.trim()}` : " 全リーグ"}` : "対象の全リーグ"}）
          </ConsoleButton>
        </div>
      </ConsolePanel>
      {missingCsv.error && (
        <ConsoleNotice tone="ng" title="ラウンド欠け一覧を作れませんでした" onClose={() => setMissingCsv({ loading: false })}>
          {missingCsv.error}
        </ConsoleNotice>
      )}
      {missingCsv.done && (
        <ConsoleNotice tone="ok" title={`${missingCsv.done} をダウンロードしました`} onClose={() => setMissingCsv({ loading: false })}>
          チームごとに、1 〜 そのチームの終わっているはずの最後のラウンドのうち、リアルタイムデータが無いラウンドを出しています（そのシーズンの試合だけ）。「予定はあるがデータが無い」は終了済データの取り直し、「予定も無い」は未来データの登録が必要です。
        </ConsoleNotice>
      )}

      {futureCsv.error && (
        <ConsoleNotice tone="ng" title="試合予定CSVを作れませんでした" onClose={() => setFutureCsv({ loading: false })}>
          {futureCsv.error}
        </ConsoleNotice>
      )}
      {futureCsv.done && (
        <ConsoleNotice tone="ok" title={`${futureCsv.done} をダウンロードしました`} onClose={() => setFutureCsv({ loading: false })}>
          中の CSV で「試合国及びカテゴリ」にラウンド（例: 「 - ラウンド 11」）を足し、「試合予定時間」を確かめてから（リアルタイムの最初の記録時刻を 15 分単位にした目安。空欄は要入力）、名前を変えずに zip にし直して
          <Link to="/admin/csv-upload/future" className="mx-1 font-bold text-indigo-600 hover:underline">
            試合予定データCSVアップロード
          </Link>
          でアップロードしてください。
        </ConsoleNotice>
      )}

      {execError && (
        <ConsoleNotice tone="ng" title={`${FETCH_KIND_LABEL[execKind]}取得の起動に失敗しました`} onClose={() => setExecError(null)}>
          {execError}
        </ConsoleNotice>
      )}
      {execResult && (
        <ConsoleNotice tone="ok" title={`${FETCH_KIND_LABEL[execKind]}取得を起動しました`} onClose={() => setExecResult(null)}>
          {`returnCd: ${execResult.returnCd ?? "-"}${execResult.taskArn ? `\ntaskArn: ${execResult.taskArn}` : ""}${execResult.message ? `\nmessage: ${execResult.message}` : ""}`}
        </ConsoleNotice>
      )}
      {bulkError && (
        <ConsoleNotice tone="ng" title={`${FETCH_KIND_LABEL[bulkKind]}の一括取得に失敗しました`} onClose={() => setBulkError(null)}>
          {bulkError}
        </ConsoleNotice>
      )}
      {bulkResults.length > 0 && (
        <ConsoleNotice
          tone={bulkResults.every((r) => r.ok) ? "ok" : "ng"}
          title={`${FETCH_KIND_LABEL[bulkKind]}の一括取得: ${bulkResults.filter((r) => r.ok).length}/${bulkResults.length} バッチ成功${bulkLoading ? "（実行中…）" : ""}`}
          onClose={bulkLoading ? undefined : () => setBulkResults([])}
        >
          {bulkResults.map((r) => `バッチ${r.batch}(${r.size}件): ${r.ok ? "OK" : "失敗"} - ${r.detail}`).join("\n")}
        </ConsoleNotice>
      )}
      {error && (
        <ConsoleNotice tone="ng" title="取得に失敗しました" onClose={() => setError(null)}>
          {error}
        </ConsoleNotice>
      )}

      <ConsolePanel title="検索条件" info={lastFetchedAt ? `最終取得 ${fmtJstFixed(lastFetchedAt, true)}` : undefined}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch();
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <ConsoleField label="国名">
            <ConsoleInput value={countryInput} onChange={(e) => setCountryInput(e.target.value)} placeholder="例）日本" className="w-48" />
          </ConsoleField>
          <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-[12px] font-bold text-gray-600">なしのみ:</span>
            <ConsoleCheck checked={missingInput.future} onChange={(v) => setMissingInput((m) => ({ ...m, future: v }))}>
              未来データ
            </ConsoleCheck>
            <ConsoleCheck checked={missingInput.finished} onChange={(v) => setMissingInput((m) => ({ ...m, finished: v }))}>
              終了済データ
            </ConsoleCheck>
            <ConsoleCheck checked={missingInput.detail} onChange={(v) => setMissingInput((m) => ({ ...m, detail: v }))}>
              統計詳細データ
            </ConsoleCheck>
            <span className="text-[11px] text-gray-400">（複数選ぶと、選んだもののいずれかが「なし」）</span>
          </div>
          <ConsoleButton type="submit" variant="primary" loading={loading}>
            {!loading && <Search className="h-3.5 w-3.5" />}
            検索
          </ConsoleButton>
          <ConsoleField label="1ページの件数" className="ml-auto">
            <ConsoleSelect
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setOffset(0);
              }}
            >
              {[50, 100, 200].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </ConsoleSelect>
          </ConsoleField>
        </form>
      </ConsolePanel>

      <StatChips
        loading={loading && rows.length === 0}
        items={[
          { label: "総件数", value: fmtNum(total) },
          { label: "このページ", value: fmtNum(rows.length) },
          { label: "未来データあり", value: fmtNum(stats.futureExistsCount), tone: "ok" },
          { label: "終了済あり", value: fmtNum(stats.finishedCount), tone: "info" },
          { label: "統計詳細そろい", value: fmtNum(stats.detailCount), tone: "ok" },
          { label: "不足あり", value: fmtNum(stats.missingEitherCount), tone: stats.missingEitherCount > 0 ? "warn" : "default" },
        ]}
      />

      <ConsoleTable
        columns={columns}
        rows={rows}
        rowKey={(r) => `${r.table}:${r.seq}`}
        loading={loading}
        emptyText="データがありません。"
        onRowClick={setDetailRow}
        maxHeight="calc(100vh - 300px)"
        paging={{
          page: Math.floor(offset / pageSize) + 1,
          pageSize,
          total,
          onChange: (p) => setOffset((p - 1) * pageSize),
        }}
      />

      <ConsoleDrawer open={detailRow !== null} onClose={closeDetail} title={detailRow ? `${getRowHome(detailRow)} vs ${getRowAway(detailRow)}` : ""}>
        {detailRow && (
          <>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {detailRow.futureExists ? <StatusBadge tone="ok">未来データあり</StatusBadge> : <StatusBadge tone="ng">未来データなし</StatusBadge>}
              {detailRow.hasFinishedData ? <StatusBadge tone="info">終了済データあり</StatusBadge> : <StatusBadge tone="warn">終了済データなし</StatusBadge>}
              <DetailCountBadge row={detailRow} long />
            </div>
            {(detailRow.detailMissingTables?.length ?? 0) > 0 && (
              <p className="mb-2 text-xs text-gray-500">
                統計詳細データで無いもの: {detailRow.detailMissingTables!.join("・")}
                {detailRow.hasDetailData
                  ? "（ゴール・欠場者・モメンタムは試合によって無いことがあるため、取り直しの対象にしません）"
                  : "（「統計詳細データ取得」で取り直します）"}
              </p>
            )}

            {(detailRow.finishedFetch?.status || detailRow.detailFetch?.status) && (
              <>
                <h3 className="mb-1 mt-3 text-xs font-bold text-gray-500">取得状況</h3>
                {(
                  [
                    ["終了済データ", detailRow.finishedFetch],
                    ["統計詳細データ", detailRow.detailFetch],
                  ] as Array<[string, FetchStatusDTO | null | undefined]>
                )
                  .filter(([, f]) => Boolean(f?.status))
                  .map(([label, f]) => (
                    <DetailRow key={label} label={label}>
                      <div className="flex flex-col gap-0.5">
                        <span>
                          <FetchStatusBadge kindLabel="" f={f} />
                          <span className="ml-1 text-[11px] text-gray-500">{FETCH_STATUS_VIEW[f!.status ?? ""]?.note}</span>
                        </span>
                        <span className="font-mono text-[11px] text-gray-500">
                          依頼 {f!.requestTime ?? "-"} / 読まれた {f!.pickupTime ?? "-"} / {f!.status === "NG" ? "取れず" : "取得済"} {f!.doneTime ?? "-"}
                        </span>
                        {f!.jsonKey && <span className="break-all font-mono text-[11px] text-gray-400">{f!.jsonKey}</span>}
                      </div>
                    </DetailRow>
                  ))}
              </>
            )}

            <h3 className="mb-1 mt-3 text-xs font-bold text-gray-500">共通情報</h3>
            <DetailRow label="seq">
              <span className="font-mono">{detailRow.seq}</span>
            </DetailRow>
            <DetailRow label="matchKey">
              <span className="font-mono">{detailRow.matchKey ?? "-"}</span>
            </DetailRow>
            <DetailRow label="home">{getRowHome(detailRow)}</DetailRow>
            <DetailRow label="away">{getRowAway(detailRow)}</DetailRow>
            <DetailRow label="category">{getRowCategory(detailRow)}</DetailRow>
            <DetailRow label="futureTime">
              <span className="font-mono">{getRowFutureTime(detailRow) ? fmtJstFixed(getRowFutureTime(detailRow), true) : "-"}</span>
            </DetailRow>
            <DetailRow label="gameLink">
              <LinkText href={getRowGameLink(detailRow)} />
            </DetailRow>

            {detailRow.data && (
              <>
                <h3 className="mb-1 mt-4 text-xs font-bold text-gray-500">data 詳細</h3>
                <DetailRow label="dataCategory">{detailRow.data.dataCategory ?? "-"}</DetailRow>
                <DetailRow label="sameMatchDataCount">{detailRow.data.sameMatchDataCount ?? "-"}</DetailRow>
                <DetailRow label="gameId">
                  <span className="font-mono">{detailRow.data.gameId ?? "-"}</span>
                </DetailRow>
                <DetailRow label="gameLink">
                  <LinkText href={detailRow.data.gameLink} />
                </DetailRow>
              </>
            )}

            {detailRow.future && (
              <>
                <h3 className="mb-1 mt-4 text-xs font-bold text-gray-500">future_master 詳細</h3>
                <DetailRow label="gameTeamCategory">{detailRow.future.gameTeamCategory ?? "-"}</DetailRow>
                <DetailRow label="futureTime">
                  <span className="font-mono">{detailRow.future.futureTime ? fmtJstFixed(detailRow.future.futureTime, true) : "-"}</span>
                </DetailRow>
                <DetailRow label="gameLink">
                  <LinkText href={detailRow.future.gameLink} />
                </DetailRow>
              </>
            )}
          </>
        )}
      </ConsoleDrawer>
    </div>
  );
}
