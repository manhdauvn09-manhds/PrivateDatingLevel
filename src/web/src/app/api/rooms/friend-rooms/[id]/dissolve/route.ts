import { NextRequest, NextResponse } from 'next/server';

// TODO: Kết nối room-svc để xử lý dissolve partnership
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  // Placeholder: trả về kết quả dissolve mẫu
  return NextResponse.json({
    status: 'ok',
    dissolvedAt: new Date().toISOString(),
  });
}
