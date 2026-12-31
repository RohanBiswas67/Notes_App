import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";
import { slugify } from "@/lib/slug";

type Params = { params: { id: string } };

// GET /api/pages/[id] — get page with latest revision content and tags
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();

    const page = await prisma.page.findUnique({
      where: { id: params.id },
      include: {
        subject: true,
        revisions: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        tags: true,
      },
    });

    if (!page) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(page);
  } catch (err) {
    if (err instanceof NextResponse) return err;
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// PATCH /api/pages/[id] — update title and/or tags
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const title = typeof body.title === "string" ? body.title.trim() : "";
    const rawTags = Array.isArray(body.tags) ? body.tags : undefined;

    let tagConnectors: { id: string }[] | undefined = undefined;

    if (rawTags) {
      const seenSlugs = new Set<string>();
      const normalizedTags: { name: string; slug: string }[] = [];
      for (const entry of rawTags) {
        if (typeof entry !== "string") continue;
        const name = entry.trim().toLowerCase().replace(/^#+/, "");
        if (!name) continue;
        const slug = slugify(name);
        if (!slug || seenSlugs.has(slug)) continue;
        seenSlugs.add(slug);
        normalizedTags.push({ name, slug });
      }

      const tagOps = await Promise.all(
        normalizedTags.map(async ({ name, slug }) =>
          prisma.tag.upsert({
            where: { slug },
            update: {},
            create: { name, slug },
          })
        )
      );
      tagConnectors = tagOps.map((t) => ({ id: t.id }));
    }

    const page = await prisma.page.update({
      where: { id: params.id },
      data: {
        ...(title ? { title } : {}),
        ...(tagConnectors ? { tags: { set: tagConnectors } } : {}),
      },
      include: { tags: true },
    });

    return NextResponse.json(page);
  } catch (err) {
    if (err instanceof NextResponse) return err;
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === "P2025") {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      if (err.code === "P2002") {
        return NextResponse.json({ error: "Tag conflict" }, { status: 409 });
      }
    }
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// DELETE /api/pages/[id]
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();

    await prisma.page.delete({ where: { id: params.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof NextResponse) return err;
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error(err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
