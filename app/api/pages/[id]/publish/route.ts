import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";
import { renderMarkdown, extractPageReferences } from "@/lib/render";

type Params = { params: { id: string } };

// POST /api/pages/[id]/publish — publish the page
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();

    const page = await prisma.page.findUnique({
      where: { id: params.id },
      include: {
        subject: { select: { slug: true } },
        revisions: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });

    if (!page) return NextResponse.json({ error: "Not found" }, { status: 404 });

    let latestRevision = page.currentRevisionId
      ? await prisma.pageRevision.findFirst({
          where: { id: page.currentRevisionId, pageId: page.id },
        })
      : null;

    if (!latestRevision) {
      latestRevision = page.revisions[0] ?? null;
    }

    if (!latestRevision) {
      return NextResponse.json({ error: "No content to publish" }, { status: 400 });
    }

    // Pre-render markdown -> HTML at publish time
    const contentHtml = await renderMarkdown(latestRevision.contentMd);
    const refs = extractPageReferences(latestRevision.contentMd);

    // Resolve target paths (subject/slug) -> page id for all pages
    const allPages = await prisma.page.findMany({
      select: {
        id: true,
        slug: true,
        subject: { select: { slug: true } },
      },
    });
    const pathToId = new Map<string, string>();
    for (const p of allPages) {
      pathToId.set(`${p.subject.slug}/${p.slug}`, p.id);
    }

    const thisPath = `${page.subject.slug}/${page.slug}`;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.pageRevision.update({
        where: { id: latestRevision.id },
        data: { contentHtml, isAutosave: false },
      });

      // Replace outgoing edges for this page atomically
      await tx.pageReference.deleteMany({ where: { sourcePageId: params.id } });
      if (refs.length) {
        await tx.pageReference.createMany({
          data: refs.map((r) => ({
            sourcePageId: params.id,
            targetPageId: pathToId.get(r.targetPath) ?? null,
            targetPath: r.targetPath,
            anchor: r.anchor,
            label: r.label,
          })),
        });
      }

      // Back-resolve any previously dangling references pointing to this page
      await tx.pageReference.updateMany({
        where: { targetPath: thisPath, targetPageId: null },
        data: { targetPageId: page.id },
      });

      return tx.page.update({
        where: { id: params.id },
        data: {
          status: "published",
          currentRevisionId: latestRevision.id,
          publishedAt: new Date(),
        },
      });
    });

    return NextResponse.json(updated);
  } catch (err) {
    if (err instanceof NextResponse) return err;
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// DELETE /api/pages/[id]/publish — unpublish
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();

    const updated = await prisma.page.update({
      where: { id: params.id },
      data: { status: "draft" },
    });

    return NextResponse.json(updated);
  } catch (err) {
    if (err instanceof NextResponse) return err;
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
