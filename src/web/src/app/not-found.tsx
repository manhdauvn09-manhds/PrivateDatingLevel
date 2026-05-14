// PHASE-19-seo2 — Brand-aware 404. Catches any unmatched route at the App Router level.
import Link from "next/link";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Không tìm thấy trang",
  // PHASE-19-seo4: defense-in-depth — root layout đã noindex toàn site;
  // explicit noindex ở 404 đảm bảo nếu accidentally bỏ root robots
  // thì 404 page vẫn không vào index.
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-5xl font-bold">404</p>
      <h1 className="text-xl font-semibold">Không tìm thấy trang</h1>
      <p className="text-sm text-muted-foreground">
        Liên kết có thể đã hết hạn hoặc viết sai. Quay về trang chính để tiếp tục.
      </p>
      <Link
        href="/"
        className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-accent"
      >
        Về trang chính
      </Link>
    </main>
  );
}
