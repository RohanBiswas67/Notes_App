import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";

type Params = { params: { id: string } };

// PATCH /api/pages/[id]/autosave
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const session = await requireAdmin();
    const body = await req.json();
    const { contentMd } = body;

    if (typeof contentMd !== "string") {
      return NextResponse.json({ error: "contentMd required" }, { status: 400 });
    }

    const revision = await prisma.pageRevision.create({
      data: {
        pageId: params.id,
        contentMd,
        contentHtml: "",
        authorId: session.user.id as string,
        isAutosave: true,
      },
    });

    await prisma.page.update({
      where: { id: params.id },
      data: { currentRevisionId: revision.id, updatedAt: new Date() },
    });

    // Prune: keep last 20 autosaves + all explicit save points
    const autosaves = await prisma.pageRevision.findMany({
      where: { pageId: params.id, isAutosave: true },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });

    if (autosaves.length > 20) {
      const toDelete = autosaves.slice(20).map((r: { id: string }) => r.id);
      await prisma.pageRevision.deleteMany({ where: { id: { in: toDelete } } });
    }

    return NextResponse.json({ ok: true, revisionId: revision.id });
  } catch (err) {
    if (err instanceof NextResponse) return err;
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
