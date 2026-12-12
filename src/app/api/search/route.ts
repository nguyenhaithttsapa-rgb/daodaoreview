import { NextRequest, NextResponse } from 'next/server';
import { queryEdgeSearchAsync } from '@/lib/r2Store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q') || '';
    const cat = searchParams.get('cat') || 'Tất cả';
    const offset = parseInt(searchParams.get('offset') || '0', 10) || 0;
    const limit = parseInt(searchParams.get('limit') || '36', 10) || 36;

    const result = await queryEdgeSearchAsync({ q, cat, offset, limit });

    return NextResponse.json(result, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { total: 0, items: [], topShorts: [], error: err?.message || 'Search failed' },
      { status: 500 }
    );
  }
}
