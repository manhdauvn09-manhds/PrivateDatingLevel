// Public routes (splash, sign-in, onboarding…). Centred card layout.
import type { ReactNode } from "react";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-border bg-card/60 p-8 shadow-xl backdrop-blur">
        {children}
      </div>
    </div>
  );
}
