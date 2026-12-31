import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/guards";
import { slugifyOrFallback, uniqueSlug } from "@/lib/slug";

// GET /api/subjects — list subjects with topics (drafts visible only to admins)
export async function GET() {
  try {
    const session = await auth();
    const isAdmin = session?.user?.role === "admin";

    const subjects = await prisma.subject.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        topics: {
          ...(isAdmin ? {} : { where: { status: "published" } }),
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            title: true,
            slug: true,
            status: true,
            sortOrder: true,
            subjectId: true,
          },
        },
      },
    });
    return NextResponse.json(subjects);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// POST /api/subjects — create a new subject
export async function POST(req: NextRequest) {
  try {
    await requireAdmin();

    const body = await req.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "Name required" }, { status: 400 });
    }

    const existingSlugs = (await prisma.subject.findMany({ select: { slug: true } })).map(
      (s: { slug: string }) => s.slug
    );
    const slug = uniqueSlug(slugifyOrFallback(name, "subject"), existingSlugs);
    const maxOrder = await prisma.subject.aggregate({ _max: { sortOrder: true } });
    const sortOrder = (maxOrder._max.sortOrder ?? -1) + 1;

    const subject = await prisma.subject.create({
      data: { name, slug, sortOrder },
      include: { topics: true },
    });

    return NextResponse.json(subject, { status: 201 });
  } catch (err) {
    if (err instanceof NextResponse) return err;
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
