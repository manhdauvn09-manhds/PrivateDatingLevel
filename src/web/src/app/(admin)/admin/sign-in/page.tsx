// SCR-41 — Admin Sign-in (`/admin/sign-in`).
// Same OIDC flow as user sign-in; BE flag `is_admin=true` then unlocks /admin/*.
"use client";

import { ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdminSignInPage() {
  return (
    <main className="mx-auto max-w-sm space-y-4 p-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-500" aria-hidden />
            Đăng nhập Admin
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Sử dụng cùng SSO công ty. Quyền admin được xác định bởi cờ{" "}
            <code>is_admin</code> trên tài khoản.
          </p>
          <Button asChild className="w-full">
            <a href="/api/auth/start?next=/admin">Đăng nhập SSO</a>
          </Button>
          <p className="text-xs text-muted-foreground">
            Nếu bạn không phải admin, đường dẫn này sẽ chuyển về trang chính sau khi đăng nhập.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
