import { NextRequest, NextResponse } from 'next/server';

// TODO: Kết nối room-svc để lấy trạng thái partnership
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  // Placeholder: trả về trạng thái partnered mẫu
  return NextResponse.json({
    status: 'ok',
    data: {
      partnered: true,
      partnerName: 'John',
      since: '2026-04-13',
    },
  });
}
