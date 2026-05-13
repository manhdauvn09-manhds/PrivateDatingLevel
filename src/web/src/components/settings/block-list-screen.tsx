import React from 'react';
import { useBlockList, useUnblockUser, useClearAllBlocks } from '@/hooks/use-block-list';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { toast } from 'sonner';

export function BlockListScreen() {
  const { data, isLoading, isError } = useBlockList();
  const unblock = useUnblockUser();
  const clearAll = useClearAllBlocks();

  const handleUnblock = async (userId: string) => {
    try {
      await unblock.mutateAsync(userId);
      toast.success('Đã bỏ chặn thành công.');
    } catch {
      toast.error('Có lỗi xảy ra. Thử lại?');
    }
  };

  const handleClearAll = async () => {
    try {
      await clearAll.mutateAsync();
      toast.success('Đã xóa toàn bộ danh sách chặn.');
    } catch {
      toast.error('Có lỗi xảy ra. Thử lại?');
    }
  };

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-bold mb-4">Danh sách chặn</h1>
      {isLoading ? (
        <div>Đang tải...</div>
      ) : isError ? (
        <div>Không thể tải danh sách chặn.</div>
      ) : (
        <>
          <div className="mb-2 text-sm">
            Bạn đã chặn {data?.data?.length ?? 0} người dùng
          </div>
          <Button variant="outline" className="mb-4" onClick={handleClearAll} disabled={clearAll.status === 'pending'}>
            Xóa toàn bộ danh sách chặn
          </Button>
          <ul className="space-y-4">
            {data?.data?.map((u: any) => (
              <li key={u.id} className="flex items-center gap-3 border-b pb-2">
                <Avatar src={u.avatar} alt={u.nickname} />
                <div className="flex-1">
                  <div className="font-semibold">@{u.nickname}</div>
                  <div className="text-xs text-muted-foreground">Chặn từ: {u.blockedAt}</div>
                </div>
                <Button size="sm" variant="destructive" onClick={() => handleUnblock(u.id)} disabled={unblock.status === 'pending'}>
                  Bỏ chặn
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
