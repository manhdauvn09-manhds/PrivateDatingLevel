import { NextRequest, NextResponse } from 'next/server';

// TODO: Kết nối admin-svc để gửi report
export async function POST(req: NextRequest) {
  // Placeholder: luôn trả về ok
  return NextResponse.json({ status: 'ok' });
}
