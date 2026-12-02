// リーグ名の置き換え（データカテゴリ統一管理から開くモーダル。2026-12-02 追加）
//  リーグ名が途中で変わったとき（例: ブラジル「セリエ A ベターノ」→「セリエ A」）に、
//  static_data.data_category と future_master.game_team_category の「国: リーグ」の部分だけを置き換える。
//  後ろの「 - ラウンド N」はそのまま残る。
//  GET  /v1/api/real-time-data/league-names?country=   国: リーグごとの件数
//  POST /v1/api/real-time-data/league-rename/preview   確認（何も変えない）
//  POST /v1/api/real-time-data/league-rename           実行
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { ConsoleButton, ConsoleField, ConsoleInput, ConsoleModal, ConsoleNotice, ConsoleSelect } from "../../../api/commonAdminDesign";

const API_BASE = "/v1/api/real-time-data";

type LeagueNameStat = {
  country: string;
  league: string;
  rows: number;
  matches: number;
  firstDay: string | null;
  lastDay: string | null;
  minRound: number | null;
  maxRound: number | null;
};

type LeagueRenameResponse = {
  responseCode: string;
  message: string;
  fromCategory: string | null;
  toCategory: string | null;
  from: LeagueNameStat | null;
  to: LeagueNameStat | null;
  overlapMatches: number;
  futureRows: number;
  updatedStaticRows: number;
  updatedFutureRows: number;
};

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

async function postJson(url: string, body: unknown): Promise<LeagueRenameResponse> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => null)) as LeagueRenameResponse | null;
  if (!json) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  return json;
}

const statLine = (s: LeagueNameStat | null) =>
  s
    ? `${s.rows.toLocaleString()} 行・${s.matches} 試合・${s.firstDay ?? "?"} 〜 ${s.lastDay ?? "?"}${s.minRound != null ? `・ラウンド ${s.minRound}〜${s.maxRound}` : ""}`
    : "なし";

type Props = { open: boolean; onClose: () => void; onDone: () => void };

export default function LeagueRenameModal({ open, onClose, onDone }: Props) {
  const [all, setAll] = useState<LeagueNameStat[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [country, setCountry] = useState("");
  const [fromLeague, setFromLeague] = useState("");
  const [toLeague, setToLeague] = useState("");
  const [preview, setPreview] = useState<LeagueRenameResponse | null>(null);
  const [result, setResult] = useState<LeagueRenameResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoadError(null);
    getJson<LeagueNameStat[]>(`${API_BASE}/league-names`)
      .then(setAll)
      .catch((e: Error) => setLoadError(e.message));
  }, [open]);

  const countries = useMemo(() => Array.from(new Set(all.map((l) => l.country))).sort((a, b) => a.localeCompare(b, "ja")), [all]);
  const leagues = useMemo(() => all.filter((l) => l.country === country), [all, country]);

  // 入力が変わったら確認をやり直す
  useEffect(() => {
    setPreview(null);
    setResult(null);
    setError(null);
  }, [country, fromLeague, toLeague]);

  const req = { country, fromLeague, toLeague: toLeague.trim() };
  const ready = country !== "" && fromLeague !== "" && req.toLeague !== "" && req.toLeague !== fromLeague;

  const doPreview = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await postJson(`${API_BASE}/league-rename/preview`, req);
      if (r.responseCode !== "200") setError(r.message);
      else setPreview(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const doRename = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await postJson(`${API_BASE}/league-rename`, req);
      if (r.responseCode !== "200") {
        setError(r.message);
        return;
      }
      setResult(r);
      setPreview(null);
      setAll(await getJson<LeagueNameStat[]>(`${API_BASE}/league-names`));
      setFromLeague("");
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConsoleModal
      open={open}
      onClose={onClose}
      busy={busy}
      width={760}
      title="リーグ名の置き換え"
      description="リーグ名が途中で変わったときに、リアルタイムデータ（static_data）と試合予定（future_master）のリーグ名だけを新しい名前にそろえます。「 - ラウンド N」はそのまま残ります。"
      footer={
        <div className="flex justify-end gap-2">
          <ConsoleButton onClick={onClose} disabled={busy}>
            閉じる
          </ConsoleButton>
          {preview ? (
            <ConsoleButton variant="danger" onClick={() => void doRename()} loading={busy}>
              置き換える（{(preview.from?.rows ?? 0).toLocaleString()} 行＋試合予定 {preview.futureRows} 行）
            </ConsoleButton>
          ) : (
            <ConsoleButton variant="primary" onClick={() => void doPreview()} loading={busy} disabled={!ready}>
              確認する
            </ConsoleButton>
          )}
        </div>
      }
    >
      <div className="space-y-3">
        {loadError && <ConsoleNotice tone="ng" title="リーグ名の一覧を取得できませんでした">{loadError}</ConsoleNotice>}

        <div className="flex flex-wrap items-end gap-2">
          <ConsoleField label="国">
            <ConsoleSelect
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setFromLeague("");
                setToLeague("");
              }}
              className="w-40"
            >
              <option value="">選んでください</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </ConsoleSelect>
          </ConsoleField>
          <ConsoleField label="旧リーグ名（置き換えられる方）">
            <ConsoleSelect value={fromLeague} onChange={(e) => setFromLeague(e.target.value)} className="w-56" disabled={!country}>
              <option value="">選んでください</option>
              {leagues.map((l) => (
                <option key={l.league} value={l.league}>
                  {l.league}（{l.rows.toLocaleString()} 行）
                </option>
              ))}
            </ConsoleSelect>
          </ConsoleField>
          <ArrowRight className="mb-2 h-4 w-4 text-gray-400" />
          <ConsoleField label="新リーグ名（今の名前）">
            <ConsoleInput value={toLeague} onChange={(e) => setToLeague(e.target.value)} list="league-rename-to" placeholder="例）セリエ A" className="w-56" disabled={!country} />
            <datalist id="league-rename-to">
              {leagues
                .filter((l) => l.league !== fromLeague)
                .map((l) => (
                  <option key={l.league} value={l.league} />
                ))}
            </datalist>
          </ConsoleField>
        </div>

        {country && leagues.length > 0 && (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left text-gray-500">
                <th className="py-1">{country} のリーグ名</th>
                <th>行</th>
                <th>試合</th>
                <th>期間</th>
                <th>ラウンド</th>
              </tr>
            </thead>
            <tbody>
              {leagues.map((l) => (
                <tr key={l.league} className={`border-b ${l.league === fromLeague ? "bg-red-50" : l.league === req.toLeague ? "bg-emerald-50" : ""}`}>
                  <td className="py-1 font-bold">{l.league}</td>
                  <td>{l.rows.toLocaleString()}</td>
                  <td>{l.matches}</td>
                  <td>
                    {l.firstDay} 〜 {l.lastDay}
                  </td>
                  <td>{l.minRound != null ? `${l.minRound}〜${l.maxRound}` : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {error && <ConsoleNotice tone="ng" title="できませんでした">{error}</ConsoleNotice>}

        {preview && (
          <ConsoleNotice tone="warn" title="この内容で置き換えます（まだ変えていません）">
            <div className="space-y-1">
              <div>
                <b>{preview.fromCategory}</b> → <b>{preview.toCategory}</b>
              </div>
              <div>旧: {statLine(preview.from)}</div>
              <div>新（今）: {statLine(preview.to)}</div>
              <div>試合予定（future_master）: {preview.futureRows} 行</div>
              {preview.overlapMatches > 0 && <div>両方の名前に行がある試合: {preview.overlapMatches} 試合（置き換えると 1 つの名前にまとまります）</div>}
              <div className="text-[11px]">元に戻すときは、旧と新を入れ替えて置き換えることはできません（もともと新の名前だった行も一緒に変わるため）。必要なら先に static_data をバックアップしてください。</div>
            </div>
          </ConsoleNotice>
        )}

        {result && (
          <ConsoleNotice tone="ok" title="置き換えました">
            {result.message}
            <div className="mt-1 text-[11px]">統計（統計用CSV・統計テーブル）は旧リーグ名のまま残っています。必要なら作り直してください。</div>
          </ConsoleNotice>
        )}
      </div>
    </ConsoleModal>
  );
}
