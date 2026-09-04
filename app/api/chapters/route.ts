import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";
import { slugify, uniqueSlug } from "@/lib/slug";

// POST /api/chapters — create chapter inside a subject
export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
  } catch (err) {
    return err as NextResponse;
  }

  const body = await req.json();
  const { name, subjectId } = body;
  if (!name?.trim() || !subjectId) {
    return NextResponse.json({ error: "name and subjectId required" }, { status: 400 });
  }

  const existingSlugs = (
    await prisma.chapter.findMany({ where: { subjectId }, select: { slug: true } })
  ).map((c: { slug: string }) => c.slug);

  const slug = uniqueSlug(slugify(name), existingSlugs);
  const maxOrder = await prisma.chapter.aggregate({
    where: { subjectId },
    _max: { sortOrder: true },
  });
  const sortOrder = (maxOrder._max.sortOrder ?? -1) + 1;

  const chapter = await prisma.chapter.create({
    data: { name: name.trim(), slug, subjectId, sortOrder },
    include: { pages: true },
  });

  return NextResponse.json(chapter, { status: 201 });
}
