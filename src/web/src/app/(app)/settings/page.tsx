// SCR-38 — Settings main page (`/settings`).
// Sectioned navigation: Account · Privacy · Notifications · Block · App Lock · About · Account Mgmt.
"use client";

import {
  Bell,
  ChevronRight,
  Eye,
  HelpCircle,
  Lock,
  LogOut,
  Plane,
  ShieldBan,
  UserCog,
} from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { useLogout } from "@/hooks/use-logout";

interface SettingItem {
  href?: string;
  onClick?: () => void;
  icon: typeof Bell;
  label: string;
  description?: string;
  destructive?: boolean;
}

export default function SettingsPage() {
  const logout = useLogout();

  const accountItems: SettingItem[] = [
    {
      href: "/settings/privacy",
      icon: Eye,
      label: "Quyền riêng tư",
      description: "Hiển thị hồ sơ, trạng thái online, DM",
    },
    {
      href: "/settings/notifications",
      icon: Bell,
      label: "Thông báo",
      description: "Bật/tắt theo loại",
    },
    {
      href: "/settings/vacation",
      icon: Plane,
      label: "Chế độ tạm nghỉ",
      description: "Tạm ẩn khỏi gợi ý mà không xoá tài khoản",
    },
  ];

  const safetyItems: SettingItem[] = [
    {
      href: "/settings/block-list",
      icon: ShieldBan,
      label: "Danh sách chặn",
      description: "Quản lý người đã chặn",
    },
    {
      href: "/settings/app-lock",
      icon: Lock,
      label: "Khoá ứng dụng",
      description: "Sinh trắc / PIN — chỉ lưu trên thiết bị",
    },
  ];

  const accountMgmtItems: SettingItem[] = [
    {
      href: "/settings/account",
      icon: UserCog,
      label: "Tài khoản",
      description: "Đổi nickname, tạm dừng, xoá tài khoản",
    },
    {
      onClick: () => void logout(),
      icon: LogOut,
      label: "Đăng xuất",
    },
  ];

  const aboutItems: SettingItem[] = [
    {
      href: "/onboarding",
      icon: HelpCircle,
      label: "Giới thiệu / Hướng dẫn",
    },
  ];

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <PageHeader title="Cài đặt" />

      <Section title="Tài khoản" items={accountItems} />
      <Section title="An toàn" items={safetyItems} />
      <Section title="Quản lý tài khoản" items={accountMgmtItems} />
      <Section title="Khác" items={aboutItems} />

      <p className="pt-2 text-center text-xs text-muted-foreground">
        Private LevelUp · v2.0.0
      </p>
    </main>
  );
}

function Section({ title, items }: { title: string; items: SettingItem[] }) {
  return (
    <section aria-labelledby={`sec-${title}`}>
      <h2 id={`sec-${title}`} className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
        {title}
      </h2>
      <Card>
        <ul className="divide-y divide-border">
          {items.map((item) => {
            const Icon = item.icon;
            const inner = (
              <span className={`flex items-center gap-3 px-4 py-3 ${item.destructive ? "text-destructive" : ""}`}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                <span className="flex-1 text-left">
                  <span className="block text-sm font-medium">{item.label}</span>
                  {item.description ? (
                    <span className="block text-xs text-muted-foreground">
                      {item.description}
                    </span>
                  ) : null}
                </span>
                {item.href ? <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden /> : null}
              </span>
            );

            return (
              <li key={item.label}>
                {item.href ? (
                  <Link href={item.href} className="block hover:bg-muted/40">
                    {inner}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={item.onClick}
                    className="block w-full hover:bg-muted/40"
                  >
                    {inner}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}
