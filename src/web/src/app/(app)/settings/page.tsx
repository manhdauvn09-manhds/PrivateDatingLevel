// SCR-33 — Settings main page
"use client";

import { BlockListScreen } from '@/components/settings/block-list-screen';
import { AppLockScreen } from '@/components/settings/app-lock-screen';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

export default function SettingsPage() {
  const [screen, setScreen] = useState<'main' | 'block' | 'lock'>('main');

  if (screen === 'block') {
    return <BlockListScreen />;
  }
  if (screen === 'lock') {
    return <AppLockScreen />;
  }

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-bold mb-4">Cài đặt</h1>
      <ul className="space-y-4">
        <li>
          <Button variant="outline" className="w-full" onClick={() => setScreen('block')}>
            Danh sách chặn
          </Button>
        </li>
        <li>
          <Button variant="outline" className="w-full" onClick={() => setScreen('lock')}>
            Khóa ứng dụng
          </Button>
        </li>
      </ul>
    </main>
  );
}
