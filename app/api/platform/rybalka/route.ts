import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const root = resolve(process.cwd(), 'games/rybalka');
    return NextResponse.json({
      game: readFileSync(resolve(root, 'game.yaml'), 'utf8'),
      story: readFileSync(resolve(root, 'story.yaml'), 'utf8'),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 404 },
    );
  }
}
