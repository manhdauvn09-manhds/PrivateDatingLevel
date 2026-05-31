// SCR-08 — Step 2 Interests. Multi-select 3..10 chips loaded from
// `/api/profile/interests`.
"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { LoadingPage } from "@/components/shared/loading-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { step2Schema } from "@/lib/profile/schemas";
import { cn } from "@/lib/utils";
import { useProfileDraftStore } from "@/stores/profile-draft-store";

import type { InterestCatalogItem } from "@/app/api/profile/interests/route";

async function fetchInterests(): Promise<InterestCatalogItem[]> {
  const res = await fetch("/api/profile/interests", { credentials: "include" });
  if (!res.ok) throw new Error(`interests_${res.status}`);
  return (await res.json()) as InterestCatalogItem[];
}

export function Step2Interests() {
  const router = useRouter();
  const draft = useProfileDraftStore((s) => s.draft.step2);
  const setStep2 = useProfileDraftStore((s) => s.setStep2);
  const [selected, setSelected] = useState<number[]>(draft.interestIds ?? []);
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["interests", "catalog"],
    queryFn: fetchInterests,
  });

  function toggle(id: number) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 10 ? prev : [...prev, id],
    );
  }

  function next() {
    const parsed = step2Schema.safeParse({ interestIds: selected });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid selection");
      return;
    }
    setStep2(parsed.data);
    router.push("/profile/setup/3");
  }

  if (isLoading) return <LoadingPage />;
  if (isError || !data) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">Không tải được danh mục sở thích.</p>
        <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}>
          {isFetching ? "Đang thử lại…" : "Thử lại"}
        </Button>
      </div>
    );
  }
  if (data.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Chưa có danh mục sở thích nào khả dụng. Vui lòng thử lại.
        </p>
        <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}>
          {isFetching ? "Đang tải…" : "Tải lại"}
        </Button>
      </div>
    );
  }

  // Group by category for readability.
  const grouped = data.reduce<Record<string, InterestCatalogItem[]>>((acc, item) => {
    (acc[item.category] ??= []).push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Chọn 3–10 sở thích. Đã chọn: <strong>{selected.length}</strong>/10.
      </p>

      {Object.entries(grouped).map(([category, items]) => (
        <section key={category} className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {category}
          </h2>
          <div className="flex flex-wrap gap-2">
            {items.map((it) => {
              const active = selected.includes(it.interest_id);
              return (
                <button
                  key={it.interest_id}
                  type="button"
                  onClick={() => toggle(it.interest_id)}
                  aria-pressed={active}
                  className="rounded-full"
                >
                  <Badge
                    variant={active ? "default" : "outline"}
                    className={cn("cursor-pointer select-none px-3 py-1 text-sm", active && "ring-2 ring-brand")}
                  >
                    {it.name_vi ?? it.name}
                  </Badge>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      <div className="flex gap-2">
        <Button variant="ghost" onClick={() => router.push("/profile/setup/1")} className="flex-1">
          Quay lại
        </Button>
        <Button onClick={next} className="flex-1" disabled={selected.length < 3}>
          Tiếp tục
        </Button>
      </div>
    </div>
  );
}
