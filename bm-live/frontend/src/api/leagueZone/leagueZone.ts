// 順位の圏の設定（/admin/league-zone）の API（2026-12-04 追加）
//  GET  /v1/api/admin/league-zone  シーズン情報の有効なリーグと、その圏の設定
//  POST /v1/api/admin/league-zone  変更したリーグだけ送る（全部空ならそのリーグの設定を消す）

export type LeagueZoneEntity = {
  country: string;
  league: string;
  /** 1 = 最上位（リーグレベル情報反映設定の値）。未設定は null */
  leagueLevel: number | null;
  /** 有効なチーム数 */
  teamCount: number;
  // 圏ごとの順位の範囲（何位〜何位。設定が無い圏は null。2026-12-06 変更: チーム数 → 範囲。圏どうしは連続していなくてよい）
  /** 優勝・昇格（1 部は優勝、2 部以下は自動昇格） */
  topFrom: number | null;
  topTo: number | null;
  /** 昇格プレーオフ */
  topPoFrom: number | null;
  topPoTo: number | null;
  /** 降格プレーオフ・入れ替え戦 */
  bottomPoFrom: number | null;
  bottomPoTo: number | null;
  /** 自動降格 */
  bottomFrom: number | null;
  bottomTo: number | null;
  updateTime: string | null;
  updateId: string | null;
};

export type LeagueZoneItem = {
  country: string;
  league: string;
  topFrom: number | null;
  topTo: number | null;
  topPoFrom: number | null;
  topPoTo: number | null;
  bottomPoFrom: number | null;
  bottomPoTo: number | null;
  bottomFrom: number | null;
  bottomTo: number | null;
};

const BASE_URL = "/v1/api/admin/league-zone";

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    if (body?.message) return body.message;
  }
  const text = await res.text().catch(() => "");
  return `${fallback}: ${res.status} ${text}`.trim();
}

export async function fetchLeagueZones(): Promise<LeagueZoneEntity[]> {
  const res = await fetch(BASE_URL, { headers: { Accept: "application/json" }, credentials: "include" });
  if (!res.ok) throw new Error(await errorMessage(res, "圏の設定の取得に失敗しました"));
  return res.json();
}

export async function saveLeagueZones(items: LeagueZoneItem[]): Promise<LeagueZoneEntity[]> {
  const res = await fetch(BASE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "include",
    body: JSON.stringify({ items }),
  });
  if (!res.ok) throw new Error(await errorMessage(res, "圏の設定の保存に失敗しました"));
  return res.json();
}
