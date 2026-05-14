// SCR-45 — Audit Log (`/admin/audit`).
// Append-only read view. BE never grants UPDATE/DELETE on this table.
"use client";

import { useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuditLogs } from "@/hooks/use-admin";

const FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "Tất cả" },
  { value: "admin", label: "Admin" },
  { value: "system", label: "System" },
  { value: "user", label: "User" },
];

export default function AuditLogPage() {
  const [actor, setActor] = useState<string>("");
  const { data, isLoading } = useAuditLogs({ actor_type: actor || undefined });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit log"
        description="Append-only — bản ghi không thể sửa/xoá theo policy BE."
      />

      <Tabs value={actor || "all"} onValueChange={(v) => setActor(v === "all" ? "" : v)}>
        <TabsList>
          {FILTERS.map((f) => (
            <TabsTrigger key={f.label} value={f.value || "all"}>
              {f.label}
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
      ) : (data?.logs ?? []).length === 0 ? (
        <EmptyState
          title="Không có log"
          description="Thay đổi bộ lọc hoặc tải thêm."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Thời điểm</th>
                  <th className="px-3 py-2">Actor</th>
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data?.logs.map((row) => (
                  <tr key={row.log_id}>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {new Date(row.created_at).toLocaleString("vi-VN")}
                    </td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={row.actor_type === "admin" ? "default" : "secondary"}
                      >
                        {row.actor_type}
                      </Badge>{" "}
                      <span className="font-mono text-xs">
                        {row.actor_id.slice(0, 8)}…
                      </span>
                    </td>
                    <td className="px-3 py-2">{row.action}</td>
                    <td className="px-3 py-2 text-xs">
                      {row.entity_type}
                      {row.entity_id ? `: ${row.entity_id.slice(0, 8)}…` : ""}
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
