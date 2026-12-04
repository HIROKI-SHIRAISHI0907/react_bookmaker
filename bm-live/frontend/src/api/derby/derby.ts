// ダービーの設定（/admin/derby）の API（2026-12-04 追加）

export type DerbyEntity = {
  id: number;
  country: string;
  team1: string;
  team2: string;
  derbyName: string | null;
  updateTime: string | null;
  updateId: string | null;
};

export type DerbySaveRequest = {
  id?: number | null;
  country: string;
  team1: string;
  team2: string;
  derbyName?: string | null;
};

const BASE_URL = "/v1/api/admin/derby";

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    if (body?.message) return body.message;
  }
  const text = await res.text().catch(() => "");
  return `${fallback}: ${res.status} ${text}`.trim();
}

async function getJson<T>(url: string, fallback: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: "application/json" }, credentials: "include" });
  if (!res.ok) throw new Error(await errorMessage(res, fallback));
  return res.json();
}

export const fetchDerbies = () => getJson<DerbyEntity[]>(BASE_URL, "ダービーの取得に失敗しました");
export const fetchDerbyCountries = () => getJson<string[]>(`${BASE_URL}/countries`, "国の取得に失敗しました");
export const fetchDerbyTeams = (country: string) =>
  getJson<string[]>(`${BASE_URL}/teams?country=${encodeURIComponent(country)}`, "チームの取得に失敗しました");

export async function saveDerby(req: DerbySaveRequest): Promise<DerbyEntity[]> {
  const res = await fetch(BASE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "include",
    body: JSON.stringify(req),
  });
  if (!res.ok) throw new Error(await errorMessage(res, "ダービーの保存に失敗しました"));
  return res.json();
}

export async function deleteDerby(id: number): Promise<DerbyEntity[]> {
  const res = await fetch(`${BASE_URL}/${id}`, { method: "DELETE", headers: { Accept: "application/json" }, credentials: "include" });
  if (!res.ok) throw new Error(await errorMessage(res, "ダービーの削除に失敗しました"));
  return res.json();
}
