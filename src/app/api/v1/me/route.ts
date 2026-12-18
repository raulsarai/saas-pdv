import { NextResponse } from 'next/server';
import { withAuth } from '@/server/http/with-auth';

export const GET = withAuth([], async (_req, ctx) => {
  return NextResponse.json({ role: ctx.role });
});
