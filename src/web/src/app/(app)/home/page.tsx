// SCR-11 — Home (`/home`). Suggestion deck + filter + refresh.
"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { FilterDialog } from "@/components/shared/filter-dialog";
import { LoadingPage } from "@/components/shared/loading-page";
import { SwipeDeck } from "@/components/shared/swipe-deck";
import { Button } from "@/components/ui/button";
import { isReverificationDue, useIdentityStatus } from "@/hooks/use-identity-status";
import {
  useInteract,
  useRefreshSuggestions,
  useSuggestions,
} from "@/hooks/use-suggestions";
import { useDiscoveryFilterStore } from "@/stores/discovery-filter-store";

export default function HomePage() {
  const router = useRouter();
  const tNav = useTranslations("nav");
  const filter = useDiscoveryFilterStore((s) => s.filter);
  const { data, isLoading, isError, refetch } = useSuggestions(filter);
  const interact = useInteract();
  const refresh = useRefreshSuggestions();
  const { data: identity } = useIdentityStatus();

  useEffect(() => {
    if (isReverificationDue(identity)) router.replace("/verification/reverify");
  }, [identity, router]);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{tNav("home")}</h1>
        <div className="flex items-center gap-2">
          <FilterDialog />
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              refresh.mutate(undefined, {
                onSuccess: () => toast.success("Đã làm mới gợi ý."),
                onError: () => toast.error("Không làm mới được, thử lại sau."),
              })
            }
            disabled={refresh.isPending}
            aria-busy={refresh.isPending}
            aria-label="Làm mới"
          >
            <RefreshCw className={refresh.isPending ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
          </Button>
        </div>
      </header>

      {isLoading ? <LoadingPage /> : null}

      {isError ? (
        <EmptyState
          title="Không tải được gợi ý"
          description="Vui lòng thử lại sau ít phút."
          action={<Button onClick={() => void refetch()}>Thử lại</Button>}
        />
      ) : null}

      {!isLoading && !isError && data && data.suggestions.length === 0 ? (
        <EmptyState
          title="Hết gợi ý mới"
          description="Quay lại sau hoặc làm mới để tìm kiếm thêm."
          action={
            <Button onClick={() => refresh.mutate()} disabled={refresh.isPending}>
              Làm mới ngay
            </Button>
          }
        />
      ) : null}

      {!isLoading && data && data.suggestions.length > 0 ? (
        <SwipeDeck
          cards={data.suggestions}
          onLike={(c) => interact.mutate({ action: "like", toUserId: c.pseudo_id })}
          onSkip={(c) => interact.mutate({ action: "skip", toUserId: c.pseudo_id })}
          onTap={(c) => router.push(`/profile/${encodeURIComponent(c.pseudo_id)}`)}
        />
      ) : null}
    </div>
  );
}
