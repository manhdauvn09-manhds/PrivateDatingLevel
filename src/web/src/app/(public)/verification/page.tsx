// SCR-04 — Verification Status. Reads `/api/identity/status` and renders a
// status-specific view (pending / verified / failed / suspended).
"use client";

import { CheckCircle2, Clock, ShieldAlert, ShieldX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { LoadingPage } from "@/components/shared/loading-page";
import { Button } from "@/components/ui/button";
import { useIdentityStatus } from "@/hooks/use-identity-status";

const ICONS = {
  pending: Clock,
  verified: CheckCircle2,
  failed: ShieldX,
  suspended: ShieldAlert,
  deactivated: ShieldX,
} as const;

const TONE = {
  pending: "text-amber-500",
  verified: "text-emerald-500",
  failed: "text-destructive",
  suspended: "text-destructive",
  deactivated: "text-destructive",
} as const;

export default function VerificationPage() {
  const router = useRouter();
  const t = useTranslations("verification");
  const tCommon = useTranslations("common");
  const { data, isLoading, isError, refetch } = useIdentityStatus();

  // When the backend transitions pending → verified, take the user home.
  useEffect(() => {
    if (data?.status === "verified") {
      const id = setTimeout(() => router.replace("/home"), 1200);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [data?.status, router]);

  if (isLoading) return <LoadingPage />;
  if (isError || !data) {
    return (
      <section className="flex flex-col items-center gap-4 text-center">
        <ShieldAlert className="h-10 w-10 text-destructive" aria-hidden />
        <p className="text-sm text-muted-foreground">{tCommon("error")}</p>
        <Button variant="outline" onClick={() => void refetch()}>
          {tCommon("retry")}
        </Button>
      </section>
    );
  }

  const Icon = ICONS[data.status];
  const titleKey = data.status as keyof typeof ICONS;

  return (
    <section className="flex flex-col items-center gap-5 text-center">
      <Icon className={`h-12 w-12 ${TONE[data.status]}`} aria-hidden />
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t(`title.${titleKey}`)}</h1>
        <p className="text-sm text-muted-foreground">{t(`description.${titleKey}`)}</p>
      </div>

      {data.status === "pending" ? (
        <Button variant="outline" onClick={() => void refetch()}>
          {tCommon("retry")}
        </Button>
      ) : null}
      {data.status === "failed" ? (
        <Button onClick={() => router.push("/verification/reverify")}>
          {t("action.reverify")}
        </Button>
      ) : null}
      {data.status === "deactivated" ? (
        <Button variant="outline" onClick={() => router.replace("/account/deactivated")}>
          {t("action.openDeactivated")}
        </Button>
      ) : null}
    </section>
  );
}
