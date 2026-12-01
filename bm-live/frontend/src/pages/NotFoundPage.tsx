// 存在しない URL を開いたときの画面（2026-12-01 追加。以前は「NO ROUTE MATCHED」だけ表示していた）
//  ・ログインしていなくても、トップへ戻れる
//  ・未ログインならログイン画面へのリンク、担当者・管理者なら管理画面メニューへのリンクも出す
import { Link, useLocation } from "react-router-dom";
import { Home, LayoutGrid, LogIn, SearchX } from "lucide-react";
import { isAuthenticated, isStaffUser } from "../utils/auth";

export default function NotFoundPage() {
  const location = useLocation();
  const loggedIn = isAuthenticated();
  const staff = loggedIn && isStaffUser();
  const btn = "inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2 text-sm font-medium hover:bg-accent";

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm">
        <SearchX className="mx-auto h-10 w-10 text-muted-foreground" />
        <h1 className="mt-3 text-lg font-bold">ページが見つかりません</h1>
        <p className="mt-1 break-all text-xs text-muted-foreground">{location.pathname}</p>
        <p className="mt-3 text-sm text-muted-foreground">URL が間違っているか、ページが移動・削除された可能性があります。</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link to="/top" className={btn} data-testid="link-notfound-top">
            <Home className="h-4 w-4" />
            トップへ
          </Link>
          {!loggedIn && (
            <Link to="/login" state={{ from: "/top" }} className={btn} data-testid="link-notfound-login">
              <LogIn className="h-4 w-4" />
              ログイン
            </Link>
          )}
          {staff && (
            <Link to="/admin" className={btn} data-testid="link-notfound-admin">
              <LayoutGrid className="h-4 w-4" />
              管理画面メニューへ
            </Link>
          )}
        </div>
        {!loggedIn && <p className="mt-3 text-[11px] text-muted-foreground">トップ画面はログインしなくても見られます。</p>}
      </div>
    </div>
  );
}
