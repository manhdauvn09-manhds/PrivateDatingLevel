// App shell for the authenticated experience.
// PHASE-04: layout-only — no auth check yet (added in PHASE-06).
import { AppShell } from "@/components/layout/app-shell";

import type { ReactNode } from "react";


export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {/* PHASE-19-seo4: skip-to-content link — visible only on keyboard focus.
          Sidebar/topbar có nhiều nav link nên screen-reader user cần shortcut. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:border focus:border-border focus:bg-background focus:px-2 focus:py-1 focus:text-sm"
      >
        Bỏ qua phần điều hướng
      </a>
      <AppShell>{children}</AppShell>
    </>
  );
}
