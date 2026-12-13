// これからの試合の詳細の API
import { getAccessToken, getTokenType } from "../../utils/auth";
import type { ExtraStatsResponse, PreMatchLineupResponse, UpcomingBadgeResponse, UpcomingDetailResponse } from "./upcomingDetailtypes";

function authHeader(): Record<string, string> {
  const token = getAccessToken();
  return token ? { Authorization: `${getTokenType()} ${token}` } : {};
}

/** GET /v1/api/upcoming-detail?country=&league=&home=&away=&h2hLimit= */
export async function fetchUpcomingDetail(p: { country: string; league: string; home: string; away: string; h2hLimit?: number }): Promise<UpcomingDetailResponse> {
  const q = new URLSearchParams({ country: p.country, league: p.league, home: p.home, away: p.away });
  if (p.h2hLimit) q.set("h2hLimit", String(p.h2hLimit));
  const res = await fetch(`/v1/api/upcoming-detail?${q.toString()}`, {
    cache: "no-store",
    headers: { Accept: "application/json", ...authHeader() },
  });
  const ct = res.headers.get("content-type") ?? "";
  if (!res.ok) {
    // 400 は { message }
    if (ct.includes("application/json")) {
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      if (body?.message) throw new Error(body.message);
    }
    throw new Error(`HTTP ${res.status} ${res.statusText}`);
  }
  if (!ct.includes("application/json")) throw new Error("API に届いていません（JSON 以外が返りました）");
  return res.json() as Promise<UpcomingDetailResponse>;
}

/** GET /v1/api/upcoming-detail/badges?country=&league=&home=&away=&round=（チームのアイコン。2026-11-27 追加） */
export async function fetchUpcomingBadges(p: { country: string; league: string; home: string; away: string; round?: string | null; at?: string | null }): Promise<UpcomingBadgeResponse> {
  const q = new URLSearchParams({ country: p.country, league: p.league, home: p.home, away: p.away });
  if (p.round) q.set("round", p.round);
  if (p.at) q.set("at", p.at); // 開始日時（日程のアイコン用。2026-12-04 追加）
  const res = await fetch(`/v1/api/upcoming-detail/badges?${q.toString()}`, {
    cache: "no-store",
    headers: { Accept: "application/json", ...authHeader() },
  });
  const ct = res.headers.get("content-type") ?? "";
  if (!res.ok || !ct.includes("application/json")) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  return res.json() as Promise<UpcomingBadgeResponse>;
}

/** GET /v1/api/upcoming-detail/lineup?country=&league=&home=&away=&at=（試合直前のスタメン・控え・欠場者。2026-12-04 追加） */
export async function fetchPreMatchLineup(p: { country: string; league: string; home: string; away: string; at?: string | null; mid?: string | null }): Promise<PreMatchLineupResponse> {
  const q = new URLSearchParams({ country: p.country, league: p.league, home: p.home, away: p.away });
  if (p.at) q.set("at", p.at);
  if (p.mid) q.set("mid", p.mid); // 試合ID（試合中の画面から。2026-12-06 追加）
  const res = await fetch(`/v1/api/upcoming-detail/lineup?${q.toString()}`, {
    cache: "no-store",
    headers: { Accept: "application/json", ...authHeader() },
  });
  const ct = res.headers.get("content-type") ?? "";
  if (!res.ok || !ct.includes("application/json")) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  return res.json() as Promise<PreMatchLineupResponse>;
}

/** GET /v1/api/upcoming-detail/extra-stats?country=&league=&home=&away=（時間帯別の得点・退場・移動距離・天気。2026-12-13 追加） */
export async function fetchUpcomingExtraStats(p: { country: string; league: string; home: string; away: string }): Promise<ExtraStatsResponse> {
  const q = new URLSearchParams({ country: p.country, league: p.league, home: p.home, away: p.away });
  const res = await fetch(`/v1/api/upcoming-detail/extra-stats?${q.toString()}`, {
    cache: "no-store",
    headers: { Accept: "application/json", ...authHeader() },
  });
  const ct = res.headers.get("content-type") ?? "";
  if (!res.ok || !ct.includes("application/json")) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  return res.json() as Promise<ExtraStatsResponse>;
}
