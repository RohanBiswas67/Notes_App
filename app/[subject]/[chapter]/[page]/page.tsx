import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import ReaderSidebar from "@/components/ReaderSidebar";
import TableOfContents from "@/components/TableOfContents";
import { IconBook, IconSearch, IconLock } from "@/components/Icons";
import ThemeToggle from "@/components/ThemeToggle";
import { renderMarkdown } from "@/lib/render";


export const dynamic = "force-dynamic";

interface Props { params: { subject: string; chapter: string; page: string }; }

async function getData(subjectSlug: string, chapterSlug: string, pageSlug: string) {
  const page = await prisma.page.findFirst({
    where: {
      slug: pageSlug,
      status: "published",
      chapter: { slug: chapterSlug, subject: { slug: subjectSlug } },
    },
    include: {
      chapter: { include: { subject: true } },
      revisions: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      tags: true,
    },
  });
  if (!page) return null;

  const siblings = await prisma.page.findMany({
    where: { chapterId: page.chapterId, status: "published" },
    orderBy: { sortOrder: "asc" },
    select: { id: true, slug: true, title: true },
  });
  const idx  = siblings.findIndex((p: { id: string }) => p.id === page.id);
  const prev = idx > 0 ? siblings[idx - 1] : null;
  const next = idx < siblings.length - 1 ? siblings[idx + 1] : null;

  const subjects = await prisma.subject.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      chapters: {
        orderBy: { sortOrder: "asc" },
        include: {
          pages: {
            where: { status: "published" },
            orderBy: { sortOrder: "asc" },
            select: { id: true, title: true, slug: true, status: true, sortOrder: true },
          },
        },
      },
    },
  });

  // Backlinks: published pages that link to this page.
  const incoming = await prisma.pageReference.findMany({
    where: {
      targetPageId: page.id,
      sourcePage: { status: "published" },
    },
    include: {
      sourcePage: {
        select: { id: true, title: true, slug: true },
        include: {
          chapter: {
            select: { slug: true, name: true },
            include: { subject: { select: { slug: true, name: true } } },
          },
        },
      },
    },
  });

  // Deduplicate by source page (a page may reference this one more than once).
  const backlinks = Array.from(
    new Map(incoming.map((r) => [r.sourcePageId, r])).values(),
  );

  return { page, prev, next, subjects, backlinks };
}

export async function generateMetadata({ params }: Props) {
  const data = await getData(params.subject, params.chapter, params.page);
  if (!data) return { title: "Not Found" };
  return {
    title: `${data.page.title} | ${data.page.chapter.subject.name}`,
    description: data.page.revisions[0]?.contentMd?.replace(/[#*$`]/g, "").slice(0, 160),
  };
}

export default async function ReaderPage({ params }: Props) {
  const data = await getData(params.subject, params.chapter, params.page);
  if (!data) notFound();

  const { page, prev, next, subjects, backlinks = [] } = data;
  const revision = page.revisions[0];
  let contentHtml = revision?.contentHtml ?? "";
  if (!contentHtml && revision?.contentMd) {
    contentHtml = await renderMarkdown(revision.contentMd);
  }
  const chapterUrl = `/${page.chapter.subject.slug}/${page.chapter.slug}`;


  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
      {/* ── Sidebar ── */}
      <aside className="sidebar">
        <div className="sidebar-head">
          <div className="title">
            <Link href="/" style={{ color: "#fff", textDecoration: "none", display: "flex", alignItems: "center", gap: "8px" }}>
              <IconBook size={18} color="var(--gold)" />
              <span>Notes Studio</span>
            </Link>
          </div>
          <div className="sub">{page.chapter.subject.name}</div>
        </div>
        <ReaderSidebar
          subjects={subjects}
          activeSubjectSlug={page.chapter.subject.slug}
          activeChapterSlug={page.chapter.slug}
        />
        <div style={{ padding: "10px 12px 16px", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
          <Link href="/search" style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.78rem", color: "#8b93a8", textDecoration: "none", padding: "6px 10px", borderRadius: "6px" }}>
            <IconSearch size={14} /> Search notes
          </Link>
        </div>
      </aside>

      {/* ── Content + ToC ── */}
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        {/* Topbar */}
        <div className="topbar">
          <nav className="crumb">
            <Link href="/" style={{ color: "var(--gold)", textDecoration: "none" }}>Home</Link>
            <span style={{ margin: "0 5px", opacity: 0.5 }}>/</span>
            <Link href={chapterUrl} style={{ color: "var(--gold)", textDecoration: "none" }}>{page.chapter.name}</Link>
            <span style={{ margin: "0 5px", opacity: 0.5 }}>/</span>
            <span>{page.title}</span>
          </nav>
          <Link href="/search" className="tbtn" style={{ display: "inline-flex", alignItems: "center", gap: "5px" }} title="Search">
            <IconSearch size={14} />
          </Link>
          <ThemeToggle />
          <Link href="/admin/login" className="tbtn" style={{ display: "inline-flex", alignItems: "center", gap: "5px" }} title="Admin">
            <IconLock size={14} />
          </Link>
        </div>

        {/* Article row: prose + ToC */}
        <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
          {/* Scrollable article */}
          <div style={{ flex: 1, overflowY: "auto" }}>
            <article style={{ maxWidth: "680px", width: "100%", margin: "0 auto", padding: "32px 40px 80px" }}>
              {/* Breadcrumb & Tags */}
              <div style={{ fontSize: "0.72rem", color: "var(--ink-soft)", marginBottom: "16px", display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                <Link href={`/${page.chapter.subject.slug}`} style={{ color: "var(--gold)", textDecoration: "none" }}>
                  {page.chapter.subject.name}
                </Link>
                <span>/</span>
                <span>{page.chapter.name}</span>

                {page.tags && page.tags.length > 0 && (
                  <div style={{ marginLeft: "auto", display: "flex", gap: "5px", flexWrap: "wrap" }}>
                    {page.tags.map((t: { id: string; name: string }) => (
                      <Link key={t.id} href={`/search?q=${t.name}`} style={{ textDecoration: "none" }}>
                        <span className="badge" style={{ background: "var(--gold-soft)", color: "var(--gold)", border: "1px solid rgba(169,130,47,0.3)" }}>
                          #{t.name}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Rendered content */}
              {contentHtml ? (
                <div className="prose" dangerouslySetInnerHTML={{ __html: contentHtml }} />
              ) : (
                <div className="prose">
                  <p style={{ color: "var(--ink-soft)" }}>No published content yet.</p>
                </div>
              )}

              {/* Referenced by (backlinks) */}
              {backlinks.length > 0 && (
                <div style={{
                  marginBottom: "24px", paddingTop: "16px", borderTop: "1px solid var(--line)",
                  fontSize: "0.82rem",
                }}>
                  <div style={{ fontWeight: 600, marginBottom: "8px", color: "var(--ink)" }}>
                    Referenced by
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {backlinks.map((b) => (
                      <Link
                        key={b.sourcePage.id}
                        href={`/${b.sourcePage.chapter.subject.slug}/${b.sourcePage.chapter.slug}/${b.sourcePage.slug}`}
                        style={{
                          color: "var(--gold)", textDecoration: "none",
                          border: "1px solid var(--gold-soft)",
                          padding: "2px 8px", borderRadius: "999px",
                          background: "var(--gold-soft)",
                        }}
                      >
                        {b.sourcePage.title}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Prev / Next */}
              <div style={{
                display: "flex", justifyContent: "space-between", marginTop: "44px",
                paddingTop: "20px", borderTop: "1px solid var(--line)",
              }}>
                {prev ? (
                  <Link href={`/${page.chapter.subject.slug}/${page.chapter.slug}/${prev.slug}`}
                    style={{ fontSize: "0.82rem", color: "var(--gold)", textDecoration: "none", display: "flex", alignItems: "center", gap: "5px" }}>
                    ← {prev.title}
                  </Link>
                ) : <span />}
                {next ? (
                  <Link href={`/${page.chapter.subject.slug}/${page.chapter.slug}/${next.slug}`}
                    style={{ fontSize: "0.82rem", color: "var(--gold)", textDecoration: "none", display: "flex", alignItems: "center", gap: "5px" }}>
                    {next.title} →
                  </Link>
                ) : <span />}
              </div>
            </article>
          </div>

          {/* Sticky ToC — hidden on small screens */}
          <div className="toc-panel">
            <TableOfContents />
          </div>
        </div>
      </main>
    </div>
  );
}
