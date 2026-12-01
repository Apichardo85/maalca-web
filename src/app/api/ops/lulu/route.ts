import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken } from '@/lib/api-auth';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Conexión con Lulu (/ops): GET estado y avisos; POST registra el aviso de cambios de estado (solo Owner, lo valida el API).
async function forward(req: NextRequest, path: string) {
  const token = await getMaalcaApiToken();
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const apiRes = await fetch(`${API}${path}`, { method: req.method, headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  const data = await apiRes.json().catch(() => null);
  return NextResponse.json(data ?? {}, { status: apiRes.status });
}

export const GET = (req: NextRequest) => forward(req, '/api/ops/lulu');
export const POST = (req: NextRequest) => forward(req, '/api/ops/lulu/webhook');
