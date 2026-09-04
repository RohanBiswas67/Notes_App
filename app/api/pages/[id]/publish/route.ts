import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";
import { renderMarkdown } from "@/lib/render";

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

  await prisma.pageRevision.update({
    where: { id: latestRevision.id },
    data: { contentHtml, isAutosave: false },
  });


  const updated = await prisma.page.update({
    where: { id: params.id },
    data: {
      status: "published",
      currentRevisionId: latestRevision.id,
      publishedAt: new Date(),
    },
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
