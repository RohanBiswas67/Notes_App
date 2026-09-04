import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";

type Params = { params: { id: string } };

// PATCH /api/subjects/[id] — rename
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
  } catch (err) {
    return err as NextResponse;
  }

  const body = await req.json();
  const { name } = body;
  if (!name?.trim()) {
    return NextResponse.json({ error: "Name required" }, { status: 400 });
  }

  const subject = await prisma.subject.update({
    where: { id: params.id },
    data: { name: name.trim() },
  });

  return NextResponse.json(subject);
}

// DELETE /api/subjects/[id]
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
  } catch (err) {
    return err as NextResponse;
  }

  await prisma.subject.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
