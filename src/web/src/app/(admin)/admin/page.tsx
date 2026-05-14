// SCR-42 — Admin Dashboard (`/admin`). KPI cards only — zero PII.
"use client";

import { AlertTriangle, Flag, Heart, Users } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminStats } from "@/hooks/use-admin";

const KPI_LABELS = [
  { key: "active_users", label: "Người dùng đang hoạt động", icon: Users },
  { key: "pending_reports", label: "Báo cáo đang chờ", icon: Flag },
  { key: "partnerships_active", label: "Ghép đôi đang hoạt động", icon: Heart },
  {
    key: "reports_resolved_24h",
    label: "Báo cáo xử lý 24h qua",
    icon: AlertTriangle,
  },
] as const;

export default function AdminDashboardPage() {
  const { data, isLoading } = useAdminStats();

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard"
        description="Tổng quan moderation — chỉ số tổng hợp, không có PII."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {KPI_LABELS.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.key}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {kpi.label}
                </CardTitle>
                <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-7 w-20" />
                ) : (
                  <p className="text-2xl font-semibold">
                    {data?.[kpi.key] ?? 0}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
