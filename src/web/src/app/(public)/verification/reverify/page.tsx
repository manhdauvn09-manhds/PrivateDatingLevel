// SCR-05 — ReVerify Prompt. Shown when next_verification_due_at < now.
"use client";

import { ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useIdentityStatus } from "@/hooks/use-identity-status";

export default function ReverifyPage() {
  const router = useRouter();
  const t = useTranslations("verification");
  const tCommon = useTranslations("common");
  const { data } = useIdentityStatus();
  const [busy, setBusy] = useState(false);

  async function startReverify() {
    if (!data) return;
    setBusy(true);
    try {
      const res = await fetch("/api/identity/verify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok && res.status !== 202) {
        throw new Error(`reverify_${res.status}`);
      }
      router.replace("/verification");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "reverify_failed");
    } finally {
      setBusy(false);
    }
  }

  const dueDate = data?.next_verification_due_at
    ? new Date(data.next_verification_due_at).toLocaleDateString()
    : "—";

  return (
    <section className="flex flex-col items-center gap-5 text-center">
      <ShieldAlert className="h-12 w-12 text-amber-500" aria-hidden />
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("reverify.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("reverify.description", { due: dueDate })}
        </p>
      </div>

      <div className="flex w-full flex-col gap-2">
        <Button onClick={startReverify} disabled={busy} aria-busy={busy}>
          {t("reverify.cta")}
        </Button>
        <Button variant="ghost" onClick={() => router.back()}>
          {tCommon("back")}
        </Button>
      </div>
    </section>
  );
}
