// ダービーの設定  /admin/derby（2026-12-04 追加）
//  GET / POST / DELETE /v1/api/admin/derby（derby_master）
//  同じ国の 2 チームの組み合わせを登録する（ホーム・アウェーを問わず 1 組 1 行）。試合予定のアイコン「ダービーマッチ」に使う。
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import { deleteDerby, fetchDerbies, fetchDerbyCountries, fetchDerbyTeams, saveDerby, type DerbyEntity } from "../../../api/derby/derby";
import {
  ConsoleButton,
  ConsoleField,
  ConsoleInput,
  ConsoleNotice,
  ConsolePanel,
  ConsoleSelect,
  ConsoleTable,
  ConsoleToolbar,
  StatChips,
  type ConsoleColumn,
} from "../../../api/commonAdminDesign";

type Form = { id: number | null; country: string; team1: string; team2: string; derbyName: string };
const EMPTY: Form = { id: null, country: "", team1: "", team2: "", derbyName: "" };

export default function DerbyPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Form>(EMPTY);
  const [filterCountry, setFilterCountry] = useState("");
  const [keyword, setKeyword] = useState("");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const list = useQuery({ queryKey: ["admin-derby"], queryFn: fetchDerbies });
  const countries = useQuery({ queryKey: ["admin-derby-countries"], queryFn: fetchDerbyCountries, staleTime: 10 * 60_000 });
  const teams = useQuery({
    queryKey: ["admin-derby-teams", form.country],
    queryFn: () => fetchDerbyTeams(form.country),
    enabled: !!form.country,
    staleTime: 10 * 60_000,
  });

  const onDone = (items: DerbyEntity[], msg: string) => {
    setError("");
    setMessage(msg);
    setConfirmId(null);
    queryClient.setQueryData(["admin-derby"], items);
  };
  const onFail = (e: unknown) => {
    setMessage("");
    setError(e instanceof Error ? e.message : "エラーが発生しました");
  };

  const save = useMutation({
    mutationFn: () => saveDerby({ id: form.id, country: form.country, team1: form.team1, team2: form.team2, derbyName: form.derbyName }),
    onSuccess: (items) => {
      onDone(items, form.id ? "更新しました" : "登録しました");
      setForm({ ...EMPTY, country: form.country });
    },
    onError: onFail,
  });
  const remove = useMutation({ mutationFn: (id: number) => deleteDerby(id), onSuccess: (items) => onDone(items, "削除しました"), onError: onFail });

  const rows = list.data ?? [];
  const filtered = useMemo(() => {
    const k = keyword.trim();
    return rows.filter(
      (r) => (!filterCountry || r.country === filterCountry) && (!k || r.team1.includes(k) || r.team2.includes(k) || (r.derbyName ?? "").includes(k)),
    );
  }, [rows, filterCountry, keyword]);
  const rowCountries = useMemo(() => Array.from(new Set(rows.map((r) => r.country))), [rows]);

  const canSave = !!form.country && !!form.team1 && !!form.team2 && form.team1 !== form.team2;

  const columns: ConsoleColumn<DerbyEntity>[] = [
    { key: "country", header: "国", cell: (r) => r.country },
    {
      key: "teams",
      header: "組み合わせ",
      cell: (r) => (
        <span className="font-bold">
          {r.team1} <span className="font-normal text-gray-400">×</span> {r.team2}
        </span>
      ),
    },
    { key: "name", header: "ダービー名", cell: (r) => r.derbyName ?? <span className="text-gray-400">（ダービーマッチ）</span> },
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
    {
      key: "ops",
      header: "",
      align: "right",
      cell: (r) =>
        confirmId === r.id ? (
          <span className="inline-flex gap-1">
            <ConsoleButton variant="danger" onClick={() => remove.mutate(r.id)} loading={remove.isPending}>
              削除する
            </ConsoleButton>
            <ConsoleButton onClick={() => setConfirmId(null)}>やめる</ConsoleButton>
          </span>
        ) : (
          <span className="inline-flex gap-1">
            <ConsoleButton
              onClick={() => {
                setMessage("");
                setError("");
                setForm({ id: r.id, country: r.country, team1: r.team1, team2: r.team2, derbyName: r.derbyName ?? "" });
              }}
            >
              <Pencil className="h-3 w-3" />
              編集
            </ConsoleButton>
            <ConsoleButton onClick={() => setConfirmId(r.id)}>
              <Trash2 className="h-3 w-3" />
              削除
            </ConsoleButton>
          </span>
        ),
    },
  ];

  return (
    <div>
      <ConsoleToolbar
        title="ダービーの設定"
        info="derby_master"
        description="同じ国の 2 チームの組み合わせを登録します（ホーム・アウェーを問わず 1 組）。試合予定の詳細で「ダービーマッチ」（ダービー名があればその名前）のアイコンを出します。"
      >
        <ConsoleButton onClick={() => void list.refetch()} loading={list.isFetching && !list.isLoading}>
          {!(list.isFetching && !list.isLoading) && <RefreshCw className="h-3.5 w-3.5" />}
          再取得
        </ConsoleButton>
      </ConsoleToolbar>

      {message && <ConsoleNotice tone="ok" title={message} onClose={() => setMessage("")} />}
      {error && <ConsoleNotice tone="ng" title={error} onClose={() => setError("")} />}

      <ConsolePanel title={form.id ? "ダービーを編集" : "ダービーを登録"} info="国を選ぶと、その国のチーム（チームマスタの有効なチーム）から選べます">
        <div className="flex flex-wrap items-end gap-2">
          <ConsoleField label="国">
            <ConsoleSelect value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value, team1: "", team2: "" })} className="w-40">
              <option value="">選んでください</option>
              {(countries.data ?? []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </ConsoleSelect>
          </ConsoleField>
          <ConsoleField label="チーム 1">
            <ConsoleSelect value={form.team1} onChange={(e) => setForm({ ...form, team1: e.target.value })} className="w-52" disabled={!form.country}>
              <option value="">{teams.isLoading ? "読込中…" : "選んでください"}</option>
              {(teams.data ?? []).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </ConsoleSelect>
          </ConsoleField>
          <ConsoleField label="チーム 2">
            <ConsoleSelect value={form.team2} onChange={(e) => setForm({ ...form, team2: e.target.value })} className="w-52" disabled={!form.country}>
              <option value="">{teams.isLoading ? "読込中…" : "選んでください"}</option>
              {(teams.data ?? []).filter((t) => t !== form.team1).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </ConsoleSelect>
          </ConsoleField>
          <ConsoleField label="ダービー名（任意）">
            <ConsoleInput value={form.derbyName} onChange={(e) => setForm({ ...form, derbyName: e.target.value })} placeholder="例: 多摩川クラシコ" className="w-48" />
          </ConsoleField>
          <ConsoleButton variant="primary" onClick={() => save.mutate()} disabled={!canSave} loading={save.isPending}>
            {!save.isPending && (form.id ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />)}
            {form.id ? "更新" : "登録"}
          </ConsoleButton>
          {form.id && (
            <ConsoleButton onClick={() => setForm(EMPTY)}>
              <X className="h-3.5 w-3.5" />
              編集をやめる
            </ConsoleButton>
          )}
        </div>
      </ConsolePanel>

      <div className="flex flex-wrap items-end gap-2">
        <StatChips loading={list.isLoading} items={[{ label: "登録数", value: rows.length }, { label: "表示中", value: filtered.length }]} />
        <div className="mb-2.5 ml-auto flex flex-wrap items-end gap-2">
          <ConsoleField label="国">
            <ConsoleSelect value={filterCountry} onChange={(e) => setFilterCountry(e.target.value)} className="w-40">
              <option value="">すべて</option>
              {rowCountries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </ConsoleSelect>
          </ConsoleField>
          <ConsoleField label="チーム・ダービー名で絞り込み">
            <ConsoleInput value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="例: FC東京" className="w-48" />
          </ConsoleField>
        </div>
      </div>

      <ConsoleTable
        columns={columns}
        rows={filtered}
        rowKey={(r) => String(r.id)}
        loading={list.isLoading}
        error={list.isError ? (list.error instanceof Error ? list.error.message : "取得に失敗しました") : undefined}
        emptyText="ダービーはまだ登録されていません"
        plain
        maxHeight="calc(100vh - 360px)"
      />
    </div>
  );
}
