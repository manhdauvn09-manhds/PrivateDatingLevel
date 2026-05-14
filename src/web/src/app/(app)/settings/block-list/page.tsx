// `/settings/block-list` — wraps the existing BlockListScreen behind a route.
"use client";

import { PageHeader } from "@/components/shared/page-header";
import { BlockListScreen } from "@/components/settings/block-list-screen";

export default function BlockListPage() {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <PageHeader title="Danh sách chặn" backHref="/settings" />
      <BlockListScreen />
    </main>
  );
}
