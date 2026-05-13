// SCR-12 — Public profile preview (`/profile/[id]`).
// Read-only view fed by `/api/profile/[userID]` (backend filters PII).
"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { ErrorBoundary } from "@/components/shared/error-boundary";
import { LoadingPage } from "@/components/shared/loading-page";
import { PageHeader } from "@/components/shared/page-header";
import { PrivateAvatar } from "@/components/shared/private-avatar";
import { SendRequestDialog } from "@/components/shared/send-request-dialog";
import { Badge } from "@/components/ui/badge";

import type { PublicProfile } from "@/app/api/profile/[userID]/route";

async function fetchPublic(id: string): Promise<PublicProfile> {
  const res = await fetch(`/api/profile/${encodeURIComponent(id)}`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`profile_${res.status}`);
  return (await res.json()) as PublicProfile;
}

export default function PublicProfilePage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["profile", "public", params.id],
    queryFn: () => fetchPublic(params.id ?? ""),
    enabled: Boolean(params.id),
    staleTime: 60_000,
    retry: 0,
  });

  if (isLoading) return <LoadingPage />;
  if (isError || !data) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <p className="text-sm text-destructive">Không xem được hồ sơ này.</p>
      </main>
    );
  }

  return (
    <ErrorBoundary>
      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 p-4 sm:p-6">
        <PageHeader
          title={data.nickname}
          description={data.goal}
          actions={
            <SendRequestDialog
              receiverId={params.id ?? ""}
              receiverNickname={data.nickname}
            />
          }
        />
        <div className="flex items-center gap-4">
          <PrivateAvatar nickname={data.nickname} src={data.avatar_url} size="lg" />
          <div>
            <p className="text-sm text-muted-foreground">{data.gender_identity} · {data.age_bucket}</p>
          </div>
        </div>
        {data.bio ? <p className="whitespace-pre-line text-sm">{data.bio}</p> : null}
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Sở thích</h2>
          <div className="flex flex-wrap gap-2">
            {data.interests.length === 0 ? (
              <p className="text-xs text-muted-foreground">Chưa có.</p>
            ) : (
              data.interests.map((it) => (
                <Badge key={it.interest_id} variant="secondary">
                  {it.name_vi ?? it.name}
                </Badge>
              ))
            )}
          </div>
        </section>
      </main>
    </ErrorBoundary>
  );
}
