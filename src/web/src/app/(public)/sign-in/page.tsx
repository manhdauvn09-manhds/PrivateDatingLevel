// SCR-03 — SSO Sign-in.
"use client";

import { Lock } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function SignInPage() {
  const router = useRouter();
  const search = useSearchParams();
  const t = useTranslations("auth");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"sso" | "dev" | null>(null);

  const error = search.get("error");
  const next = search.get("next") ?? "/home";
  const devEnabled = process.env.NEXT_PUBLIC_APP_ENV !== "production";

  function startSSO() {
    setBusy("sso");
    const url = new URL("/api/auth/start", window.location.origin);
    url.searchParams.set("next", next);
    window.location.href = url.toString();
  }

  async function devLogin() {
    if (!email) {
      toast.error(t("emailRequired"));
      return;
    }
    setBusy("dev");
    try {
      const res = await fetch("/api/auth/dev-login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `dev_login_${res.status}`);
      }
      const body = (await res.json()) as { next?: string };
      router.replace(body.next ?? "/home");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "dev_login_failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="flex flex-col gap-6">
      <header className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          Private<span className="text-brand">LevelUp</span>
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Verified Community</p>
      </header>

      {error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {t("error")} ({error})
        </p>
      ) : null}

      <Button
        type="button"
        size="lg"
        className="w-full"
        onClick={startSSO}
        disabled={busy !== null}
        aria-busy={busy === "sso"}
      >
        <Lock className="mr-2 h-4 w-4" />
        {t("signIn")}
      </Button>

      {devEnabled ? (
        <div className="space-y-2 rounded-md border border-dashed border-border p-3">
          <p className="text-xs uppercase text-muted-foreground">{t("devLogin")}</p>
          <div className="space-y-2">
            <Label htmlFor="dev-email">Email</Label>
            <Input
              id="dev-email"
              type="email"
              placeholder="tester@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy !== null}
            />
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={devLogin}
              disabled={busy !== null}
              aria-busy={busy === "dev"}
            >
              {t("devLogin")}
            </Button>
          </div>
        </div>
      ) : null}

      <p className="text-center text-xs text-muted-foreground">
        Privacy Policy · Terms of Service
      </p>
    </section>
  );
}
