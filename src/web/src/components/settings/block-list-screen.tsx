// PHASE-19c — typed; removed `any` cast.
"use client";

import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { PrivateAvatar } from "@/components/shared/private-avatar";
import { Button } from "@/components/ui/button";
import {
  useBlockList,
  useClearAllBlocks,
  useUnblockUser,
} from "@/hooks/use-block-list";

export function BlockListScreen() {
  const { data, isLoading, isError } = useBlockList();
  const unblock = useUnblockUser();
  const clearAll = useClearAllBlocks();

  const handleUnblock = (userId: string) => {
    unblock.mutate(userId, {
      onSuccess: () => toast.success("Đã bỏ chặn thành công."),
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Có lỗi xảy ra. Thử lại?"),
    });
  };

  const handleClearAll = () => {
    if (!confirm("Xoá toàn bộ danh sách chặn? Bạn sẽ lại nhìn thấy tất cả những người đã chặn.")) {
      return;
    }
    clearAll.mutate(undefined, {
      onSuccess: (res) =>
        toast.success(`Đã xoá ${res.cleared} mục khỏi danh sách chặn.`),
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Có lỗi xảy ra. Thử lại?"),
    });
  };

  if (isLoading) return <p className="text-sm text-muted-foreground">Đang tải…</p>;
  if (isError) return <p className="text-sm text-destructive">Không thể tải danh sách chặn.</p>;

  const items = data?.data ?? [];

  if (items.length === 0) {
    return (
      <EmptyState
        title="Bạn chưa chặn ai"
        description="Khi chặn một người, họ sẽ xuất hiện ở đây để bạn có thể bỏ chặn sau."
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          Bạn đã chặn {items.length} người dùng
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={handleClearAll}
          disabled={clearAll.isPending}
        >
          Xoá toàn bộ
        </Button>
      </div>
      <ul className="space-y-2">
        {items.map((u) => (
          <li
            key={u.id}
            className="flex items-center gap-3 rounded-md border border-border p-3"
          >
            <PrivateAvatar nickname={u.nickname} src={u.avatar_url} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">@{u.nickname}</p>
              <p className="text-xs text-muted-foreground">
                Chặn từ {new Date(u.blocked_at).toLocaleDateString("vi-VN")}
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => handleUnblock(u.id)}
              disabled={unblock.isPending}
            >
              Bỏ chặn
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
