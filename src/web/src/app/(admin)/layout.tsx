// Admin shell — middleware gates /admin/* via `pld_admin` cookie (PHASE-17c).
// This layout assumes the user passed the gate; UI never renders for non-admins.
import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

const NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/reports", label: "Báo cáo" },
  { href: "/admin/users", label: "Người dùng" },
  { href: "/admin/audit", label: "Audit log" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border bg-card/40 px-6 py-3">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <ShieldAlert className="h-4 w-4 text-amber-500" aria-hidden />
          <h1 className="text-sm font-semibold text-muted-foreground">
            Admin · PrivateLevelUp
          </h1>
          <nav className="ml-6 flex gap-3 text-sm">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className="text-muted-foreground hover:text-foreground"
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 p-6">{children}</main>
    </div>
  );
}
