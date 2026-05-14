// Offline fallback served by the Service Worker when the network is unreachable.
// Kept tiny so the precached HTML is small.
import Link from "next/link";

export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-xl font-semibold">Mất kết nối</h1>
      <p className="text-sm text-muted-foreground">
        Trang này hiện không tải được do mạng. Khi có lại, bạn có thể tiếp tục dùng app.
      </p>
      <Link
        href="/"
        className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-accent"
      >
        Thử lại
      </Link>
    </main>
  );
}
