// SCR-06 — Account Deactivated. Terminal state — only allow logout.
"use client";

import { ShieldX } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

export default function DeactivatedPage() {
  const t = useTranslations("verification");
  const tNav = useTranslations("nav");

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } finally {
      window.location.assign("/sign-in");
    }
  }

  return (
    <section className="flex flex-col items-center gap-5 text-center">
      <ShieldX className="h-12 w-12 text-destructive" aria-hidden />
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title.deactivated")}</h1>
        <p className="text-sm text-muted-foreground">{t("description.deactivated")}</p>
      </div>
      <p className="text-xs text-muted-foreground">{t("contactSupport")}</p>
      <Button variant="outline" onClick={logout}>
        {tNav("logout")}
      </Button>
    </section>
  );
}
