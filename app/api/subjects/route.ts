import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";
import { slugify, uniqueSlug } from "@/lib/slug";

// GET /api/subjects — list all subjects with chapters and pages
export async function GET() {
  const subjects = await prisma.subject.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      chapters: {
        orderBy: { sortOrder: "asc" },
        include: {
          pages: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              title: true,
              slug: true,
              status: true,
              sortOrder: true,
            },
          },
        },
      },
    },
  });
  return NextResponse.json(subjects);
}

// POST /api/subjects — create a new subject
export async function POST(req: NextRequest) {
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

  const existingSlugs = (await prisma.subject.findMany({ select: { slug: true } })).map(
    (s: { slug: string }) => s.slug
  );
  const slug = uniqueSlug(slugify(name), existingSlugs);
  const maxOrder = await prisma.subject.aggregate({ _max: { sortOrder: true } });
  const sortOrder = (maxOrder._max.sortOrder ?? -1) + 1;

  const subject = await prisma.subject.create({
    data: { name: name.trim(), slug, sortOrder },
    include: { chapters: true },
  });

  return NextResponse.json(subject, { status: 201 });
}
