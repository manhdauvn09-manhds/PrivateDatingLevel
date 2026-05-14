// AppShell composes Sidebar (≥ md), Topbar (always), and BottomNav (< md).
// Pure presentational — gets no data, no auth wiring. PHASE-06 will add user info.
"use client";


import { BottomNav } from "./bottom-nav";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

import type { ReactNode } from "react";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Topbar />
      <div className="flex flex-1">
        <Sidebar className="hidden md:flex" />
        <main id="main-content" className="flex-1 px-4 pb-24 pt-4 md:px-8 md:pb-8" tabIndex={-1}>
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </main>
      </div>
      <BottomNav className="md:hidden" />
    </div>
  );
}
