import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";
import { slugify } from "@/lib/slug";

type Params = { params: { id: string } };

// GET /api/pages/[id] — get page with latest revision content and tags
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
  } catch (err) {
    return err as NextResponse;
  }

  const page = await prisma.page.findUnique({
    where: { id: params.id },
    include: {
      chapter: { include: { subject: true } },
      revisions: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      tags: true,
    },
  });

  if (!page) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(page);
}

// PATCH /api/pages/[id] — update title and/or tags
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
  } catch (err) {
    return err as NextResponse;
  }

  const body = await req.json();
  const { title, tags } = body;

  let tagConnectors: { id: string }[] | undefined = undefined;

  if (Array.isArray(tags)) {
    const tagOps = await Promise.all(
      tags.map(async (t: string) => {
        const name = t.trim().toLowerCase();
        const slug = slugify(name);
        return prisma.tag.upsert({
          where: { name },
          update: {},
          create: { name, slug },
        });
      })
    );
    tagConnectors = tagOps.map(t => ({ id: t.id }));
  }

  const page = await prisma.page.update({
    where: { id: params.id },
    data: {
      ...(title?.trim() ? { title: title.trim() } : {}),
      ...(tagConnectors ? { tags: { set: tagConnectors } } : {}),
    },
    include: { tags: true },
  });

  return NextResponse.json(page);
}

// DELETE /api/pages/[id]
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
  } catch (err) {
    return err as NextResponse;
  }

  await prisma.page.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
