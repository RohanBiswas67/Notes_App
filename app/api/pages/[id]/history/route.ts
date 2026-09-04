import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";

type Params = { params: { id: string } };

// GET /api/pages/[id]/history — get revision history
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
  } catch (err) {
    return err as NextResponse;
  }

  const revisions = await prisma.pageRevision.findMany({
    where: { pageId: params.id },
    orderBy: { createdAt: "desc" },
    include: { author: { select: { email: true } } },
  });

  return NextResponse.json(revisions);
}

// POST /api/pages/[id]/history — restore a revision
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const session = await requireAdmin();
    const body = await req.json();
    const { revisionId } = body;

    if (!revisionId) {
      return NextResponse.json({ error: "revisionId required" }, { status: 400 });
    }

    const revision = await prisma.pageRevision.findUnique({
      where: { id: revisionId, pageId: params.id },
    });

    if (!revision) return NextResponse.json({ error: "Revision not found" }, { status: 404 });

    // Create a new revision as a restore point
    const newRevision = await prisma.pageRevision.create({
      data: {
        pageId: params.id,
        contentMd: revision.contentMd,
        contentHtml: revision.contentHtml,
        authorId: session.user.id as string,
        isAutosave: false,
      },
    });

    await prisma.page.update({
      where: { id: params.id },
      data: { currentRevisionId: newRevision.id },
    });

    return NextResponse.json({ ok: true, newRevisionId: newRevision.id });
  } catch (err) {
    if (err instanceof NextResponse) return err;
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
