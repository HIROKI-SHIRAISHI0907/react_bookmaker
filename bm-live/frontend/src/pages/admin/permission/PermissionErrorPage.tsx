import { useMemo, useState } from "react";
import { Copy, RefreshCw } from "lucide-react";
import {
  ConsoleButton,
  ConsoleColumn,
  ConsoleDrawer,
  ConsoleNotice,
  ConsoleTable,
  ConsoleToolbar,
  DetailRow,
  SegmentedTabs,
  StatChips,
  StatusBadge,
  fmtNum,
} from "../../../api/commonAdminDesign";
import { useAwsApi } from "../../../api/checkData";

/* ===================================================================
 * 権限エラー確認（BM_A045。2026-12-13 追加）
 *   CloudWatch Logs の Lambda（/aws/lambda/*）・ECS（/ecs/*）の全ロググループから、権限エラー
 *   （AccessDenied・not authorized to perform など）を探して、ロール × 操作 × リソースごとに表示する。
 *   行を開くと、例のメッセージと直し方の例（IAM ポリシー・aws CLI）を出す。
 * =================================================================== */

type PermissionErrorItem = {
  logGroup: string;
  kind: string;
  role: string;
  principal: string;
  action: string;
  resource: string;
  reason: string;
  count: number;
  firstAt: string;
  lastAt: string;
  sampleMessage?: string | null;
  suggestedPolicy?: string | null;
  suggestedCommand?: string | null;
};

type PermissionErrorResponse = {
  hours: number;
  from: string;
  to: string;
  scannedGroups: number;
  totalEvents: number;
  truncated: boolean;
  items: PermissionErrorItem[];
  failedGroups: { logGroup: string; error: string }[];
};

type Hours = "1" | "6" | "24" | "72" | "168";
type KindFilter = "all" | "Lambda" | "ECS";

const HOURS_OPTIONS: { value: Hours; label: string }[] = [
  { value: "1", label: "1時間" },
  { value: "6", label: "6時間" },
  { value: "24", label: "24時間" },
  { value: "72", label: "3日" },
  { value: "168", label: "7日" },
];

/** "2026-12-13T20:10:19.411+09:00" → "2026/12/13 20:10:19" */
function fmtJst(iso?: string | null): string {
  if (!iso) return "-";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2})/);
  return m ? `${m[1]}/${m[2]}/${m[3]} ${m[4]}` : iso;
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <ConsoleButton
      size="sm"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      <Copy className="h-3.5 w-3.5" />
      {done ? "コピーしました" : "コピー"}
    </ConsoleButton>
  );
}

export default function PermissionErrorPage() {
  const [hours, setHours] = useState<Hours>("24");
  const [kind, setKind] = useState<KindFilter>("all");
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<PermissionErrorItem | null>(null);

  const state = useAwsApi<PermissionErrorResponse>(`permission-errors?hours=${hours}`, { reload });
  const data = state.data;
  const allItems = useMemo(() => data?.items ?? [], [data]);
  const items = useMemo(() => (kind === "all" ? allItems : allItems.filter((i) => i.kind === kind)), [allItems, kind]);
  const roles = useMemo(() => new Set(allItems.map((i) => i.role).filter(Boolean)).size, [allItems]);
  const kindCount = (k: KindFilter) => (k === "all" ? allItems.length : allItems.filter((i) => i.kind === k).length);

  const columns: ConsoleColumn<PermissionErrorItem>[] = [
    { key: "last", header: "最終発生", mono: true, cell: (i) => fmtJst(i.lastAt) },
    {
      key: "kind",
      header: "種類",
      cell: (i) => <StatusBadge tone={i.kind === "Lambda" ? "info" : "neutral"}>{i.kind}</StatusBadge>,
    },
    {
      key: "group",
      header: "ロググループ",
      wrap: true,
      className: "min-w-[200px] max-w-[280px] break-all font-mono text-[12px]",
      cell: (i) => i.logGroup,
    },
    { key: "role", header: "ロール", cell: (i) => (i.role ? <b>{i.role}</b> : <span className="text-gray-400">不明</span>) },
    {
      key: "action",
      header: "権限が無かった操作",
      cell: (i) => <StatusBadge tone="ng">{i.action}</StatusBadge>,
    },
    {
      key: "resource",
      header: "リソース",
      wrap: true,
      className: "min-w-[220px] max-w-[360px] break-all font-mono text-[12px]",
      cell: (i) => i.resource || <span className="text-gray-400">-</span>,
    },
    { key: "count", header: "件数", align: "right", cell: (i) => <b className="tabular-nums text-red-700">{fmtNum(i.count)}</b> },
    {
      key: "open",
      header: "直し方",
      cell: (i) => (
        <button type="button" className="text-xs font-bold text-indigo-600 hover:underline" onClick={() => setSelected(i)}>
          開く
        </button>
      ),
    },
  ];

  return (
    <div>
      <ConsoleToolbar
        title="権限エラー確認"
        info="CloudWatch Logs（/aws/lambda/*・/ecs/*）"
        description="Lambda・ECS のログから、IAM の権限が足りずに失敗したもの（AccessDenied・not authorized to perform など）を探して、ロール × 操作 × リソースごとにまとめます。「開く」で例のログと直し方（IAM ポリシーの例）を表示します。"
      >
        <SegmentedTabs options={HOURS_OPTIONS} value={hours} onChange={(v) => setHours(v)} disabled={state.loading} />
        <ConsoleButton variant="primary" onClick={() => setReload((r) => r + 1)} loading={state.loading}>
          {!state.loading && <RefreshCw className="h-3.5 w-3.5" />}
          再読み込み
        </ConsoleButton>
      </ConsoleToolbar>

      <StatChips
        items={[
          { label: "権限エラー（まとめた行）", value: `${fmtNum(allItems.length)}件`, tone: allItems.length > 0 ? "ng" : "ok" },
          { label: "ログの件数", value: `${fmtNum(data?.totalEvents ?? 0)}件` },
          { label: "ロール", value: fmtNum(roles) },
          { label: "調べたロググループ", value: fmtNum(data?.scannedGroups ?? 0) },
          { label: "期間", value: data ? `${fmtJst(data.from)} 〜 ${fmtJst(data.to)}` : "-" },
        ]}
      />

      {state.error && <ConsoleNotice tone="ng">権限エラーを取得できませんでした: {state.error}</ConsoleNotice>}
      {data?.truncated && (
        <ConsoleNotice tone="warn">件数が多いロググループは、新しいものから一部だけ数えています（1 ロググループ 300 件まで）。</ConsoleNotice>
      )}
      {data && data.failedGroups.length > 0 && (
        <ConsoleNotice tone="warn" title={`読めなかったロググループ ${data.failedGroups.length} 件`}>
          {data.failedGroups.slice(0, 5).map((f) => (
            <div key={f.logGroup} className="break-all font-mono text-[12px]">
              {f.logGroup}: {f.error}
            </div>
          ))}
        </ConsoleNotice>
      )}

      <div className="mb-2">
        <SegmentedTabs
          options={[
            { value: "all", label: "すべて", count: kindCount("all") },
            { value: "Lambda", label: "Lambda", count: kindCount("Lambda") },
            { value: "ECS", label: "ECS", count: kindCount("ECS") },
          ]}
          value={kind}
          onChange={(v) => setKind(v)}
        />
      </div>

      <ConsoleTable
        columns={columns}
        rows={items}
        rowKey={(i, idx) => `${i.logGroup}|${i.role}|${i.action}|${i.resource}|${idx}`}
        loading={state.loading}
        emptyText="この期間に権限エラーはありません。"
        onRowClick={(i) => setSelected(i)}
      />

      <ConsoleDrawer open={selected != null} title="権限エラーの詳細" onClose={() => setSelected(null)}>
        {selected && (
          <div className="space-y-2">
            <DetailRow label="ロググループ">
              <span className="break-all font-mono text-[12px]">{selected.logGroup}</span>
            </DetailRow>
            <DetailRow label="ロール">{selected.role || "不明"}</DetailRow>
            <DetailRow label="実行していたもの">{selected.principal || "-"}</DetailRow>
            <DetailRow label="権限が無かった操作">{selected.action}</DetailRow>
            <DetailRow label="リソース">
              <span className="break-all font-mono text-[12px]">{selected.resource || "-"}</span>
            </DetailRow>
            <DetailRow label="理由">{selected.reason || "-"}</DetailRow>
            <DetailRow label="件数">
              {fmtNum(selected.count)}件（{fmtJst(selected.firstAt)} 〜 {fmtJst(selected.lastAt)}）
            </DetailRow>
            <div>
              <div className="mb-1 text-xs font-bold text-gray-600">例のログ（最後の 1 件）</div>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-gray-50 p-2 font-mono text-[12px]">
                {selected.sampleMessage || "-"}
              </pre>
            </div>
            {selected.suggestedCommand ? (
              <div>
                <div className="mb-1 flex items-center gap-2 text-xs font-bold text-gray-600">
                  直し方の例（ロールに権限を足す）
                  <CopyButton text={selected.suggestedCommand} />
                </div>
                <pre className="overflow-auto whitespace-pre-wrap break-all rounded-lg bg-gray-50 p-2 font-mono text-[12px]">
                  {selected.suggestedCommand}
                </pre>
                <div className="mt-1 text-[11px] text-gray-500">
                  リソースは必要な範囲に絞ってから使ってください（例: ファイル 1 つ → フォルダ配下「/*」）。リソースが分からないときは「*」になっています。
                </div>
              </div>
            ) : (
              <ConsoleNotice tone="info">ロールか操作がログから読めないため、直し方の例は出せません。例のログを見て確認してください。</ConsoleNotice>
            )}
          </div>
        )}
      </ConsoleDrawer>
    </div>
  );
}
