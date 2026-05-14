// SCR-43 — Reports Queue (`/admin/reports`).
// Table with status filter + resolve/dismiss inline action. Pseudo-ids only.
"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useReports,
  useResolveReport,
  type ReportRow,
  type ReportStatus,
} from "@/hooks/use-admin";

const STATUSES: Array<{ value: ReportStatus | "all"; label: string }> = [
  { value: "pending", label: "Chờ xử lý" },
  { value: "under_review", label: "Đang xét" },
  { value: "resolved", label: "Đã giải quyết" },
  { value: "dismissed", label: "Đã bỏ qua" },
  { value: "all", label: "Tất cả" },
];

export default function ReportsQueuePage() {
  const [tab, setTab] = useState<ReportStatus | "all">("pending");
  const filters = tab === "all" ? {} : { status: tab as ReportStatus };
  const { data, isLoading } = useReports(filters);
  const resolve = useResolveReport();

  const handle = (row: ReportRow, action: "resolve" | "dismiss") => {
    resolve.mutate(
      { report_id: row.report_id, action },
      {
        onSuccess: () =>
          toast.success(
            action === "resolve" ? "Đã đánh dấu giải quyết." : "Đã bỏ qua báo cáo.",
          ),
        onError: (err) =>
          toast.error(err instanceof Error ? err.message : "Thao tác thất bại"),
      },
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Báo cáo" description={`Tổng: ${data?.total ?? "—"}`} />

      <Tabs value={tab} onValueChange={(v) => setTab(v as ReportStatus | "all")}>
        <TabsList>
          {STATUSES.map((s) => (
            <TabsTrigger key={s.value} value={s.value}>
              {s.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : (data?.reports ?? []).length === 0 ? (
        <EmptyState title="Không có báo cáo" description="Trống — chúc mừng moderator!" />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Người báo</th>
                  <th className="px-3 py-2">Bị báo</th>
                  <th className="px-3 py-2">Lý do</th>
                  <th className="px-3 py-2">Trạng thái</th>
                  <th className="px-3 py-2">Tạo lúc</th>
                  <th className="px-3 py-2 text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data?.reports.map((r) => (
                  <tr key={r.report_id}>
                    <td className="px-3 py-2 font-mono text-xs">
                      {r.reporter_id.slice(0, 8)}…
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">
                      <Link
                        href={`/admin/users/${encodeURIComponent(r.reported_id)}`}
                        className="hover:underline"
                      >
                        {r.reported_id.slice(0, 8)}…
                      </Link>
                    </td>
                    <td className="px-3 py-2">{r.reason}</td>
                    <td className="px-3 py-2">
                      <Badge variant={r.status === "pending" ? "destructive" : "secondary"}>
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleString("vi-VN")}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {r.status === "pending" || r.status === "under_review" ? (
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handle(r, "resolve")}
                            disabled={resolve.isPending}
                          >
                            Giải quyết
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handle(r, "dismiss")}
                            disabled={resolve.isPending}
                          >
                            Bỏ qua
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
