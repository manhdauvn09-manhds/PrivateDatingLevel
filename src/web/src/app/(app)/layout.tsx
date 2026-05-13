// App shell for the authenticated experience.
// PHASE-04: layout-only — no auth check yet (added in PHASE-06).
import { AppShell } from "@/components/layout/app-shell";

import type { ReactNode } from "react";


export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
