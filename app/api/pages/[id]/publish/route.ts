import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";
import { renderMarkdown, extractPageReferences } from "@/lib/render";

type Params = { params: { id: string } };

// POST /api/pages/[id]/publish — publish the page
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
  } catch (err) {
    return err as NextResponse;
  }

  const page = await prisma.page.findUnique({
    where: { id: params.id },
    include: { revisions: { orderBy: { createdAt: "desc" }, take: 1 } },
  });

  if (!page) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const latestRevision = page.revisions[0];
  if (!latestRevision) {
    return NextResponse.json({ error: "No content to publish" }, { status: 400 });
  }

  // Pre-render markdown → HTML at publish time
  const contentHtml = await renderMarkdown(latestRevision.contentMd);
  const refs = extractPageReferences(latestRevision.contentMd);

  // Resolve target paths (subject/chapter/slug) -> page id for all pages.
  const allPages = await prisma.page.findMany({
    include: { chapter: { include: { subject: true } } },
  });
  const pathToId = new Map<string, string>();
  for (const p of allPages) {
    pathToId.set(`${p.chapter.subject.slug}/${p.chapter.slug}/${p.slug}`, p.id);
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.pageRevision.update({
      where: { id: latestRevision.id },
      data: { contentHtml, isAutosave: false },
    });

    // Replace outgoing edges for this page atomically.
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
}

// DELETE /api/pages/[id]/publish — unpublish
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
  } catch (err) {
    return err as NextResponse;
  }

  const updated = await prisma.page.update({
    where: { id: params.id },
    data: { status: "draft" },
  });

  return NextResponse.json(updated);
}
