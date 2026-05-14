// `/settings/app-lock` — wraps the existing AppLockScreen behind a route.
"use client";

import { PageHeader } from "@/components/shared/page-header";
import { AppLockScreen } from "@/components/settings/app-lock-screen";

export default function AppLockPage() {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <PageHeader title="Khoá ứng dụng" backHref="/settings" />
      <AppLockScreen />
    </main>
  );
}
