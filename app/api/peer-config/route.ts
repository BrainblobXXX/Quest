import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function iceServersFromEnv(): RTCIceServer[] | undefined {
  const raw = process.env.PEER_ICE_SERVERS;
  if (!raw) return undefined;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return undefined;
    return value as RTCIceServer[];
  } catch {
    return undefined;
  }
}

export async function GET() {
  const host = process.env.PEER_PUBLIC_HOST ?? process.env.PEER_HOST ?? '';
  if (!host) {
    return NextResponse.json({ host: null }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const iceServers = iceServersFromEnv();
  return NextResponse.json({
    host,
    port: Number(process.env.PEER_PUBLIC_PORT ?? process.env.PEER_PORT ?? 9000),
    path: process.env.PEER_PATH ?? '/peerjs',
    secure: process.env.PEER_SECURE === 'true',
    key: process.env.PEER_KEY ?? 'peerjs',
    ...(iceServers ? { iceServers } : {}),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
