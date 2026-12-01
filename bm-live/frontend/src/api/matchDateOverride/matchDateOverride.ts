// 試合日時補正（/v1/api/admin/match-date-override。2026-12-01 追加）
export type MatchDateStatus = "OVERRIDE" | "FUTURE" | "UNRESOLVED";

export type MatchDateOverrideItem = {
  matchKey: string;
  matchId: string | null;
  roundNo: number | null;
  dataCategory: string | null;
  home: string | null;
  away: string | null;
  /** 手動取得の行の record_time（取り直した日） */
  firstRecordTime: string | null;
  lastRecordTime: string | null;
  rowCount: number;
  fin: boolean;
  /** 試合予定マスタの試合予定日時（試合 ID で紐づいたとき） */
  futureTime: string | null;
  /** 手動で入れた試合日時 */
  overrideTime: string | null;
  note: string | null;
  status: MatchDateStatus;
};

export type MatchDateOverrideList = { items: MatchDateOverrideItem[]; unresolved: number; future: number; override: number };
export type MatchDateLeague = { country: string; league: string; teamCount: number };
export type MatchDateCandidate = { mid: string | null; time: string | null; category: string | null; home: string; away: string };

const BASE = "/v1/api/admin/match-date-override";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "include", ...init, headers: { Accept: "application/json", "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const body = (await res.json().catch(() => null)) as (T & { message?: string }) | null;
  if (!res.ok) throw new Error(body?.message || `HTTP ${res.status}`);
  return body as T;
}

export const fetchMatchDateLeagues = () => call<MatchDateLeague[]>(`${BASE}/leagues`);
export const fetchMatchDateList = (country: string, league: string) =>
  call<MatchDateOverrideList>(`${BASE}?${new URLSearchParams({ country, league }).toString()}`);
export const fetchMatchDateCandidates = (home: string, away: string) =>
  call<MatchDateCandidate[]>(`${BASE}/candidates?${new URLSearchParams({ home, away }).toString()}`);
export const saveMatchDate = (body: {
  matchKey: string;
  matchId: string | null;
  country: string;
  league: string;
  roundNo: number | null;
  home: string | null;
  away: string | null;
  matchTime: string;
  note: string;
}) => call<{ message: string }>(BASE, { method: "PUT", body: JSON.stringify(body) });
export const deleteMatchDate = (matchKey: string) =>
  call<{ message: string }>(`${BASE}?${new URLSearchParams({ matchKey }).toString()}`, { method: "DELETE" });
