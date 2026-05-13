import { NextRequest, NextResponse } from 'next/server';

// TODO: Kết nối profile-svc để lấy danh sách block
export async function GET(req: NextRequest) {
  // Placeholder: trả về danh sách block mẫu
  return NextResponse.json({
    status: 'ok',
    data: [
      { id: '1', nickname: 'alice', avatar: '/avatars/alice.png', blockedAt: '2026-04-10' },
      { id: '2', nickname: 'bob', avatar: '/avatars/bob.png', blockedAt: '2026-03-20' },
      { id: '3', nickname: 'charlie', avatar: '/avatars/charlie.png', blockedAt: '2026-04-28' },
    ],
  });
}

// TODO: Kết nối profile-svc để unblock
export async function DELETE(req: NextRequest) {
  // Placeholder: luôn trả về ok
  return NextResponse.json({ status: 'ok' });
}

// TODO: Kết nối profile-svc để block user mới
export async function POST(req: NextRequest) {
  // Placeholder: luôn trả về ok
  return NextResponse.json({ status: 'ok' });
}
