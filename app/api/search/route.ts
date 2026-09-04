import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// GET /api/search?q=query
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) return NextResponse.json([]);

  const cleanQ = q.replace(/^#/, "");

  const results = await prisma.page.findMany({
    where: {
      status: "published",
      OR: [
        { title: { contains: cleanQ } },
        {
          revisions: {
            some: { contentMd: { contains: cleanQ } },
          },
        },
        {
          tags: {
            some: { name: { contains: cleanQ } },
          },
        },
      ],
    },
    include: {
      chapter: {
        include: { subject: true },
      },
      revisions: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { contentMd: true },
      },
      tags: true,
    },
    take: 20,
  });

  const formatted = results.map((page: any) => ({
    id: page.id,
    title: page.title,
    slug: page.slug,
    subject: page.chapter.subject.name,
    subjectSlug: page.chapter.subject.slug,
    chapter: page.chapter.name,
    chapterSlug: page.chapter.slug,
    excerpt: page.revisions[0]?.contentMd?.slice(0, 200) ?? "",
    tags: page.tags?.map((t: { name: string }) => t.name) ?? [],
  }));

  return NextResponse.json(formatted);
}
