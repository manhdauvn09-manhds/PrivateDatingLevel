import React, { useState } from 'react';
import { Button } from '@/components/ui/button';

export function AppLockScreen() {
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [timeout, setTimeout] = useState(30);

  // TODO: Thực hiện lưu trạng thái vào localStorage, sử dụng WebAuthn/PIN thực tế

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-bold mb-4">Khóa ứng dụng</h1>
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <span>Khóa sinh trắc học</span>
          <Button variant={biometricEnabled ? 'default' : 'outline'} onClick={() => setBiometricEnabled((v) => !v)}>
            {biometricEnabled ? 'Đang bật' : 'Bật'}
          </Button>
        </div>
        <div className="flex items-center justify-between mb-2">
          <span>Khóa bằng mã PIN</span>
          <Button variant={pinEnabled ? 'default' : 'outline'} onClick={() => setPinEnabled((v) => !v)}>
            {pinEnabled ? 'Đang bật' : 'Bật'}
          </Button>
        </div>
        <div className="flex items-center justify-between mb-2">
          <span>Thời gian khóa sau (giây)</span>
          <input
            type="number"
            min={5}
            max={300}
            value={timeout}
            onChange={(e) => setTimeout(Number(e.target.value))}
            className="w-20 border rounded px-2 py-1 text-right"
          />
        </div>
        <Button variant="destructive" className="mt-4 w-full" onClick={() => {
          setBiometricEnabled(false);
          setPinEnabled(false);
          setTimeout(30);
        }}>
          Tắt tất cả khóa
        </Button>
      </div>
      <div className="text-xs text-muted-foreground">
        * Tính năng này chỉ lưu trên thiết bị, không đồng bộ lên server.
      </div>
    </main>
  );
}
