// 順位の圏の設定（/admin/league-zone）の API（2026-12-04 追加）
//  GET  /v1/api/admin/league-zone  シーズン情報の有効なリーグと、その圏の設定
//  POST /v1/api/admin/league-zone  変更したリーグだけ送る（4 つとも空ならそのリーグの設定を消す）

export type LeagueZoneEntity = {
  country: string;
  league: string;
  /** 1 = 最上位（リーグレベル情報反映設定の値）。未設定は null */
  leagueLevel: number | null;
  /** 有効なチーム数 */
  teamCount: number;
  /** 上位 N チーム（1 部は優勝、2 部以下は自動昇格） */
  topCount: number | null;
  /** その下 N チーム（昇格プレーオフ） */
  topPoCount: number | null;
  /** 降格圏の上 N チーム（降格プレーオフ・入れ替え戦） */
  bottomPoCount: number | null;
  /** 下位 N チーム（自動降格） */
  bottomCount: number | null;
  updateTime: string | null;
  updateId: string | null;
};

export type LeagueZoneItem = {
  country: string;
  league: string;
  topCount: number | null;
  topPoCount: number | null;
  bottomPoCount: number | null;
  bottomCount: number | null;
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
