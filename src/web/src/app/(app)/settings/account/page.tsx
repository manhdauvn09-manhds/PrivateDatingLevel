// SCR-40 — Account & Privacy (`/settings/account`).
// 3 actions: change nickname (cooldown), deactivate (30-day grace), permanent delete (phrase confirm).
"use client";

import { AlertTriangle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useChangeNickname,
  useDeactivateAccount,
  useDeleteAccount,
} from "@/hooks/use-account";

const DELETE_PHRASE = "XOÁ TÀI KHOẢN";

export default function AccountPage() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [deletePhrase, setDeletePhrase] = useState("");
  const [deleteStep, setDeleteStep] = useState<"idle" | "ack" | "phrase">("idle");

  const changeNickname = useChangeNickname();
  const deactivate = useDeactivateAccount();
  const deleteAccount = useDeleteAccount();

  const handleNickname = () => {
    if (!nickname.trim()) {
      toast.error("Vui lòng nhập nickname.");
      return;
    }
    changeNickname.mutate(
      { nickname: nickname.trim() },
      {
        onSuccess: (res) => {
          toast.success(
            `Đã đổi nickname. Lần đổi kế tiếp: ${new Date(res.next_change_allowed_at).toLocaleDateString("vi-VN")}.`,
          );
          setNickname("");
        },
        onError: (err) =>
          toast.error(err instanceof Error ? err.message : "Đổi nickname thất bại"),
      },
    );
  };

  const handleDeactivate = () => {
    if (!confirm("Tạm dừng tài khoản 30 ngày? Bạn có thể đăng nhập lại để khôi phục.")) return;
    deactivate.mutate(undefined, {
      onSuccess: () => {
        toast.success("Đã tạm dừng tài khoản.");
        router.replace("/account/deactivated");
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Tạm dừng thất bại"),
    });
  };

  const handleDelete = () => {
    deleteAccount.mutate(deletePhrase, {
      onSuccess: (res) => {
        toast.success(
          `Đã đặt lịch xoá. Hoàn tất sau ngày ${new Date(res.scheduled_deletion_at).toLocaleDateString("vi-VN")}.`,
        );
        router.replace("/sign-in");
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Xoá tài khoản thất bại"),
    });
  };

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <PageHeader title="Tài khoản" backHref="/settings" />

      {/* Change nickname */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Đổi nickname</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label htmlFor="new-nickname">Nickname mới (3–32 ký tự, không chứa SĐT/email)</Label>
          <Input
            id="new-nickname"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={32}
            placeholder="vd: dieu_vy_2025"
          />
          <p className="text-xs text-muted-foreground">
            Cooldown 30 ngày sau mỗi lần đổi (server enforce).
          </p>
          <Button onClick={handleNickname} disabled={changeNickname.isPending || !nickname.trim()}>
            {changeNickname.isPending ? "Đang đổi…" : "Đổi nickname"}
          </Button>
        </CardContent>
      </Card>

      {/* Deactivate */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tạm dừng tài khoản</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Ẩn toàn bộ hồ sơ trong 30 ngày. Đăng nhập lại bất kỳ lúc nào để khôi phục.
          </p>
          <Button
            variant="outline"
            onClick={handleDeactivate}
            disabled={deactivate.isPending}
          >
            {deactivate.isPending ? "Đang tạm dừng…" : "Tạm dừng"}
          </Button>
        </CardContent>
      </Card>

      {/* Delete account */}
      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-destructive">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            Xoá tài khoản
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {deleteStep === "idle" ? (
            <>
              <p className="text-sm">
                Xoá vĩnh viễn sau <strong>30 ngày</strong> grace. Mọi tin nhắn, lời mời sẽ bị xoá.
                Ảnh đại diện được giữ trong backup ngắn hạn theo policy.
              </p>
              <Button variant="destructive" onClick={() => setDeleteStep("ack")}>
                Tôi muốn xoá tài khoản
              </Button>
            </>
          ) : deleteStep === "ack" ? (
            <>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                <li>Sau khi xác nhận, không thể huỷ bằng FE.</li>
                <li>Nếu đang trong ghép đôi → ghép đôi cũng huỷ.</li>
                <li>Hoàn tác chỉ qua đăng nhập trước hết hạn 30 ngày (BE enforce).</li>
              </ul>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setDeleteStep("idle")}>
                  Huỷ
                </Button>
                <Button variant="destructive" onClick={() => setDeleteStep("phrase")}>
                  Tiếp tục
                </Button>
              </div>
            </>
          ) : (
            <>
              <Label htmlFor="delete-phrase">
                Gõ chính xác <strong>{DELETE_PHRASE}</strong> để xác nhận
              </Label>
              <Input
                id="delete-phrase"
                value={deletePhrase}
                onChange={(e) => setDeletePhrase(e.target.value)}
                placeholder={DELETE_PHRASE}
                autoComplete="off"
              />
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setDeleteStep("ack");
                    setDeletePhrase("");
                  }}
                  disabled={deleteAccount.isPending}
                >
                  Quay lại
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleDelete}
                  disabled={
                    deleteAccount.isPending || deletePhrase.trim() !== DELETE_PHRASE
                  }
                >
                  {deleteAccount.isPending ? "Đang gửi…" : "Xoá vĩnh viễn"}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
