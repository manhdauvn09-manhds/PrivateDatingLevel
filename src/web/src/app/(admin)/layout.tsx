// Admin shell skeleton — PHASE-15 will add the role guard + sidebar items.
import type { ReactNode } from "react";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border bg-card/40 px-6 py-3">
        <h1 className="text-sm font-semibold text-muted-foreground">Admin · PrivateLevelUp</h1>
      </header>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
