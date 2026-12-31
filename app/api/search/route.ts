import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// GET /api/search?q=query
export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams.get("q")?.trim();
    if (!q) return NextResponse.json([]);

    const cleanQ = q.replace(/^#+/, "").trim();
    if (!cleanQ) return NextResponse.json([]);
    const lowerQ = cleanQ.toLowerCase();

    const pages = await prisma.page.findMany({
      where: {
        status: "published",
      },
      include: {
        subject: { select: { name: true, slug: true } },
        revisions: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { contentMd: true },
        },
        tags: { select: { name: true } },
      },
    });

    // Filter against the CURRENT revision only (so deleted text in old revisions doesn't match)
    // and match case-insensitively across title, content, subject name, and tags.
    const matched = pages
      .filter((page) => {
        const latestMd = page.revisions[0]?.contentMd ?? "";
        return (
          page.title.toLowerCase().includes(lowerQ) ||
          page.subject.name.toLowerCase().includes(lowerQ) ||
          latestMd.toLowerCase().includes(lowerQ) ||
          page.tags.some((t) => t.name.toLowerCase().includes(lowerQ))
        );
      })
      .slice(0, 20);

    const formatted = matched.map((page) => ({
      id: page.id,
      title: page.title,
      slug: page.slug,
      subject: page.subject.name,
      subjectSlug: page.subject.slug,
      topicSlug: page.slug,
      excerpt: page.revisions[0]?.contentMd?.slice(0, 200) ?? "",
      tags: page.tags.map((t) => t.name),
    }));

    return NextResponse.json(formatted);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}
