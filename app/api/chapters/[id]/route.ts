import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";

type Params = { params: { id: string } };

// PATCH /api/chapters/[id] — rename
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
  } catch (err) {
    return err as NextResponse;
  }

  const body = await req.json();
  const { name } = body;
  if (!name?.trim()) return NextResponse.json({ error: "Name required" }, { status: 400 });

  const chapter = await prisma.chapter.update({
    where: { id: params.id },
    data: { name: name.trim() },
  });

  return NextResponse.json(chapter);
}

// DELETE /api/chapters/[id]
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
  } catch (err) {
    return err as NextResponse;
  }

  await prisma.chapter.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
