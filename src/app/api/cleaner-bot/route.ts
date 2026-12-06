import { NextResponse } from 'next/server';
import { adminCleanCatalogAsync } from '@/lib/r2Admin';

export async function POST() {
  try {
    const result = await adminCleanCatalogAsync();

    return NextResponse.json({
      success: true,
      ...result,
      message: `Bot đã quét xong: Đã loại bỏ ${result.removedDuplicates} video trùng lặp và ${result.removedEmptyEmbeds} video không có nhúng hợp lệ!`,
    });
  } catch (error: any) {
    console.error('Cleaner bot error:', error);
    return NextResponse.json({ error: 'Lỗi khi bot làm sạch: ' + error?.message }, { status: 500 });
  }
}
