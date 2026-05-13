// SCR-10 — My Profile (`/profile/me`).
// View + edit nickname / bio; manage avatar; show interests/values.
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { AvatarUploader } from "@/components/shared/avatar-uploader";
import { ErrorBoundary } from "@/components/shared/error-boundary";
import { LoadingPage } from "@/components/shared/loading-page";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLogout } from "@/hooks/use-logout";
import { useProfile } from "@/hooks/use-profile";
import { containsPii } from "@/lib/profile/pii";

const editSchema = z.object({
  nickname: z
    .string()
    .min(3, "nickname.tooShort")
    .max(32, "nickname.tooLong")
    .regex(/^[\p{L}\p{N}_\-. ]+$/u, "nickname.invalidChars")
    .refine((v) => !containsPii(v), "nickname.containsPii"),
  bio: z
    .string()
    .max(280, "bio.tooLong")
    .refine((v) => !containsPii(v), "bio.containsPii")
    .optional()
    .or(z.literal("")),
});
type EditValues = z.infer<typeof editSchema>;

export default function MyProfilePage() {
  const { data, isLoading, isError, refetch } = useProfile();
  const qc = useQueryClient();
  const logout = useLogout();

  const form = useForm<EditValues>({
    resolver: zodResolver(editSchema),
    defaultValues: { nickname: data?.user.nickname ?? "", bio: data?.user.bio ?? "" },
    values: { nickname: data?.user.nickname ?? "", bio: data?.user.bio ?? "" },
  });

  const save = useMutation({
    mutationFn: async (values: EditValues) => {
      const res = await fetch("/api/profile/me", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: values.nickname, bio: values.bio ?? "" }),
      });
      if (!res.ok) throw new Error(`save_${res.status}`);
      return res.json();
    },
    onSuccess: () => {
      toast.success("Đã lưu hồ sơ.");
      void qc.invalidateQueries({ queryKey: ["profile", "me"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "save_failed"),
  });

  if (isLoading) return <LoadingPage />;
  if (isError || !data) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <p className="text-sm text-destructive">Không tải được hồ sơ.</p>
        <Button onClick={() => void refetch()} className="mt-3">
          Thử lại
        </Button>
      </main>
    );
  }

  return (
    <ErrorBoundary>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4 sm:p-6">
        <PageHeader
          title="Hồ sơ của tôi"
          description="Quản lý ảnh, biệt danh và giới thiệu của bạn."
          actions={
            <Button variant="ghost" size="sm" onClick={() => void logout()}>
              <LogOut className="mr-2 h-4 w-4" aria-hidden />
              Đăng xuất
            </Button>
          }
        />

        <AvatarUploader
          currentUrl={data.user.avatar_url}
          nickname={data.user.nickname}
          onUploaded={() => void qc.invalidateQueries({ queryKey: ["profile", "me"] })}
        />

        <form
          onSubmit={(e) => void form.handleSubmit((v) => save.mutate(v))(e)}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="nickname">Biệt danh</Label>
            <Input id="nickname" {...form.register("nickname")} />
            {form.formState.errors.nickname ? (
              <p className="text-xs text-destructive">{form.formState.errors.nickname.message}</p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="bio">Giới thiệu ngắn</Label>
            <Textarea id="bio" rows={4} {...form.register("bio")} />
            {form.formState.errors.bio ? (
              <p className="text-xs text-destructive">{form.formState.errors.bio.message}</p>
            ) : null}
          </div>
          <Button type="submit" disabled={save.isPending} aria-busy={save.isPending}>
            Lưu thay đổi
          </Button>
        </form>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Sở thích</h2>
          <div className="flex flex-wrap gap-2">
            {data.interests.length === 0 ? (
              <p className="text-xs text-muted-foreground">Chưa chọn sở thích nào.</p>
            ) : (
              data.interests.map((it) => (
                <Badge key={it.interest_id} variant="secondary">
                  {it.name_vi ?? it.name}
                </Badge>
              ))
            )}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Giá trị quan trọng</h2>
          <div className="flex flex-wrap gap-2">
            {data.values.length === 0 ? (
              <p className="text-xs text-muted-foreground">Chưa thiết lập.</p>
            ) : (
              data.values.map((v) => <Badge key={v} variant="outline">{v}</Badge>)
            )}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Điều không chấp nhận</h2>
          <div className="flex flex-wrap gap-2">
            {data.deal_breakers.length === 0 ? (
              <p className="text-xs text-muted-foreground">Chưa thiết lập.</p>
            ) : (
              data.deal_breakers.map((v) => <Badge key={v} variant="destructive">{v}</Badge>)
            )}
          </div>
        </section>

        <p className="text-xs text-muted-foreground">
          Hoàn thiện hồ sơ: {data.user.profile_completeness}%
        </p>
      </main>
    </ErrorBoundary>
  );
}
