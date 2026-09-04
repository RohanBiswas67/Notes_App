import Link from "next/link";
import { prisma } from "@/lib/db";
import ReaderSidebar from "@/components/ReaderSidebar";
import { IconBook, IconSearch, IconLock } from "@/components/Icons";
import ThemeToggle from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Notes Studio",
  description: "Browse subjects, chapters, and published notes.",
};

async function getData() {
  const subjects = await prisma.subject.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      chapters: {
        orderBy: { sortOrder: "asc" },
        include: {
          pages: {
            where: { status: "published" },
            orderBy: { sortOrder: "asc" },
            select: { id: true, title: true, slug: true, status: true, publishedAt: true, sortOrder: true },
          },
        },
      },
    },
  });

  const recent = await prisma.page.findMany({
    where: { status: "published" },
    orderBy: { publishedAt: "desc" },
    take: 6,
    include: { chapter: { include: { subject: true } } },
  });

  return { subjects, recent };
}

export default async function HomePage() {
  const { subjects, recent } = await getData();
  const totalPages = subjects.reduce((s: number, subj: any) => s + subj.chapters.reduce((cs: number, c: any) => cs + c.pages.length, 0), 0);

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
      {/* ── Sidebar ── */}
      <aside className="sidebar">
        <div className="sidebar-head">
          <div className="title">
            <IconBook size={20} color="var(--gold)" />
            <span>Notes Studio</span>
          </div>
          <div className="sub">Browse notes</div>
        </div>
        <ReaderSidebar subjects={subjects} />
        <div style={{ padding: "10px 12px 16px", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
          <Link href="/search" style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.78rem", color: "#8b93a8", textDecoration: "none", padding: "6px 10px", borderRadius: "6px", transition: "all 0.15s" }}>
            <IconSearch size={14} /> Search notes
          </Link>
          <Link href="/admin/login" style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.78rem", color: "#8b93a8", textDecoration: "none", padding: "6px 10px", borderRadius: "6px", transition: "all 0.15s" }}>
            <IconLock size={14} /> Admin login
          </Link>
        </div>
      </aside>

      {/* ── Main ── */}
      <main style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column" }}>
        {/* Topbar */}
        <div className="topbar">
          <div className="crumb" style={{ fontWeight: 600, fontSize: "0.88rem", color: "var(--ink)" }}>
            Welcome
          </div>
          <Link href="/search" className="tbtn" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <IconSearch size={14} /> Search
          </Link>
          <ThemeToggle />
          <Link href="/admin/login" className="tbtn" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <IconLock size={14} /> Admin
          </Link>
        </div>

        {/* Hero banner */}
        <div style={{
          background: "linear-gradient(135deg, var(--ink) 0%, #263148 100%)",
          color: "#fff",
          padding: "40px 44px 36px",
        }}>
          <h1 style={{ margin: "0 0 8px", fontSize: "1.9rem", fontWeight: 700, letterSpacing: "-0.02em", display: "flex", alignItems: "center", gap: "10px" }}>
            <IconBook size={26} color="var(--gold)" /> Notes Studio
          </h1>
          <p style={{ margin: 0, color: "#8b93a8", fontSize: "0.9rem" }}>
            {subjects.length} subject{subjects.length !== 1 ? "s" : ""} · {totalPages} published page{totalPages !== 1 ? "s" : ""}
          </p>
        </div>

        <div style={{ padding: "28px 44px 60px", flex: 1 }}>
          {/* Recently published */}
          {recent.length > 0 && (
            <section style={{ marginBottom: "36px" }}>
              <h2 style={{ fontSize: "0.7rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-soft)", margin: "0 0 14px" }}>
                Recently published
              </h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "14px" }}>
                {recent.map((page: any) => (
                  <Link
                    key={page.id}
                    href={`/${page.chapter.subject.slug}/${page.chapter.slug}/${page.slug}`}
                    className="card"
                    style={{ textDecoration: "none" }}
                  >
                    <div style={{ fontSize: "0.65rem", fontWeight: 600, color: "var(--gold)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "8px" }}>
                      {page.chapter.subject.name} / {page.chapter.name}
                    </div>
                    <div style={{ fontSize: "0.95rem", fontWeight: 600, color: "var(--ink)", lineHeight: 1.35 }}>
                      {page.title}
                    </div>
                    {page.publishedAt && (
                      <div style={{ fontSize: "0.7rem", color: "var(--ink-soft)", marginTop: "10px" }}>
                        {new Date(page.publishedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* All subjects */}
          <section>
            <h2 style={{ fontSize: "0.7rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-soft)", margin: "0 0 14px" }}>
              All subjects
            </h2>

            {subjects.length === 0 ? (
              <div style={{ textAlign: "center", padding: "60px 0", color: "var(--ink-soft)" }}>
                <p>No content published yet.</p>
                <Link href="/admin/login" className="tbtn" style={{ marginTop: "16px", display: "inline-flex" }}>
                  Go to admin
                </Link>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {subjects.map((subj: any) => {
                  const pageCount = subj.chapters.reduce((s: number, c: any) => s + c.pages.length, 0);
                  return (
                    <div key={subj.id} style={{
                      background: "var(--panel)",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-lg)",
                      padding: "16px 22px",
                    }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
                        <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>{subj.name}</h3>
                        <span style={{ fontSize: "0.72rem", color: "var(--ink-soft)", background: "#f0eee7", padding: "2px 10px", borderRadius: "999px" }}>
                          {pageCount} page{pageCount !== 1 ? "s" : ""}
                        </span>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "7px" }}>
                        {subj.chapters.map((chap: any) => chap.pages.map((page: any) => (
                          <Link
                            key={page.id}
                            href={`/${subj.slug}/${chap.slug}/${page.slug}`}
                            style={{
                              fontSize: "0.8rem", color: "var(--gold)", textDecoration: "none",
                              padding: "3px 10px", border: "1px solid var(--gold-soft)",
                              borderRadius: "999px", background: "var(--gold-soft)",
                              transition: "background 0.12s, border-color 0.12s",
                            }}
                          >
                            {page.title}
                          </Link>
                        )))}
                        {pageCount === 0 && (
                          <span style={{ fontSize: "0.78rem", color: "var(--ink-soft)" }}>No published pages yet</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
