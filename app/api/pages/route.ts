import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";
import { slugifyOrFallback, uniqueSlug } from "@/lib/slug";

// POST /api/pages — create a new topic (page) in a subject
export async function POST(req: NextRequest) {
  try {
    const session = await requireAdmin();

    const body = await req.json().catch(() => null);
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const subjectId = typeof body?.subjectId === "string" ? body.subjectId.trim() : "";
    if (!title || !subjectId) {
      return NextResponse.json({ error: "title and subjectId required" }, { status: 400 });
    }

    const subject = await prisma.subject.findUnique({
      where: { id: subjectId },
      select: { id: true },
    });
    if (!subject) {
      return NextResponse.json({ error: "Subject not found" }, { status: 404 });
    }

    const existingSlugs = (
      await prisma.page.findMany({ where: { subjectId }, select: { slug: true } })
    ).map((p: { slug: string }) => p.slug);

    const slug = uniqueSlug(slugifyOrFallback(title, "page"), existingSlugs);
    const maxOrder = await prisma.page.aggregate({
      where: { subjectId },
      _max: { sortOrder: true },
    });
    const sortOrder = (maxOrder._max?.sortOrder ?? -1) + 1;
    const initialMd = `# ${title}\n\nStart writing here...`;

    const result = await prisma.$transaction(async (tx) => {
      const page = await tx.page.create({
        data: { title, slug, subjectId, sortOrder, status: "draft" },
      });

      const revision = await tx.pageRevision.create({
        data: {
          pageId: page.id,
          contentMd: initialMd,
          contentHtml: "",
          authorId: session.user.id as string,
          isAutosave: false,
        },
      });

      const updated = await tx.page.update({
        where: { id: page.id },
        data: { currentRevisionId: revision.id },
      });

      return { ...updated, currentRevision: revision };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof NextResponse) return err;
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
