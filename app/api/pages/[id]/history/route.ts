import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";
import { extractPageReferences, renderMarkdown } from "@/lib/render";

type Params = { params: { id: string } };

// GET /api/pages/[id]/history — get revision history
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();

    const page = await prisma.page.findUnique({
      where: { id: params.id },
      select: { id: true },
    });
    if (!page) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }

    const revisions = await prisma.pageRevision.findMany({
      where: { pageId: params.id },
      orderBy: { createdAt: "desc" },
      include: { author: { select: { email: true } } },
    });

    return NextResponse.json(revisions);
  } catch (err) {
    if (err instanceof NextResponse) return err;
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// POST /api/pages/[id]/history — restore a revision
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const session = await requireAdmin();
    const body = await req.json().catch(() => null);
    const revisionId = typeof body?.revisionId === "string" ? body.revisionId : "";

    if (!revisionId) {
      return NextResponse.json({ error: "revisionId required" }, { status: 400 });
    }

    const [page, revision] = await Promise.all([
      prisma.page.findUnique({
        where: { id: params.id },
        select: { id: true, status: true },
      }),
      prisma.pageRevision.findFirst({
        where: { id: revisionId, pageId: params.id },
      }),
    ]);

    if (!page) return NextResponse.json({ error: "Page not found" }, { status: 404 });
    if (!revision) return NextResponse.json({ error: "Revision not found" }, { status: 404 });

    const contentHtml =
      page.status === "published" ? await renderMarkdown(revision.contentMd) : "";
    const refs = page.status === "published" ? extractPageReferences(revision.contentMd) : [];

    const pathToId = new Map<string, string>();
    if (refs.length > 0) {
      const allPages = await prisma.page.findMany({
        select: { id: true, slug: true, subject: { select: { slug: true } } },
      });
      for (const p of allPages) {
        pathToId.set(`${p.subject.slug}/${p.slug}`, p.id);
      }
    }

    const newRevision = await prisma.$transaction(async (tx) => {
      const created = await tx.pageRevision.create({
        data: {
          pageId: params.id,
          contentMd: revision.contentMd,
          contentHtml,
          authorId: session.user.id as string,
          isAutosave: false,
        },
      });

      if (page.status === "published") {
        await tx.pageReference.deleteMany({ where: { sourcePageId: params.id } });
        if (refs.length > 0) {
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
      }

      await tx.page.update({
        where: { id: params.id },
        data: { currentRevisionId: created.id },
      });

      return created;
    });

    return NextResponse.json({ ok: true, newRevisionId: newRevision.id });
  } catch (err) {
    if (err instanceof NextResponse) return err;
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
