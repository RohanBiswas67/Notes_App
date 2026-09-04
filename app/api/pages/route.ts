import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";
import { slugify, uniqueSlug } from "@/lib/slug";

// POST /api/pages — create a new page in a chapter
export async function POST(req: NextRequest) {
  try {
    const session = await requireAdmin();

    const body = await req.json();
    const { title, chapterId } = body;
    if (!title?.trim() || !chapterId) {
      return NextResponse.json({ error: "title and chapterId required" }, { status: 400 });
    }

    const existingSlugs = (
      await prisma.page.findMany({ where: { chapterId }, select: { slug: true } })
    ).map((p: { slug: string }) => p.slug);

    const slug = uniqueSlug(slugify(title), existingSlugs);
    const maxOrder = await prisma.page.aggregate({
      where: { chapterId },
      _max: { sortOrder: true },
    });
    const sortOrder = (maxOrder._max.sortOrder ?? -1) + 1;
    const initialMd = `# ${title.trim()}\n\nStart writing here...`;

    const page = await prisma.page.create({
      data: { title: title.trim(), slug, chapterId, sortOrder, status: "draft" },
    });

    const revision = await prisma.pageRevision.create({
      data: {
        pageId: page.id,
        contentMd: initialMd,
        contentHtml: "",
        authorId: session.user.id as string,
        isAutosave: false,
      },
    });

    const updated = await prisma.page.update({
      where: { id: page.id },
      data: { currentRevisionId: revision.id },
    });

    return NextResponse.json({ ...updated, currentRevision: revision }, { status: 201 });
  } catch (err) {
    if (err instanceof NextResponse) return err;
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
