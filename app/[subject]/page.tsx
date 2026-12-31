import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import ReaderSidebar from "@/components/ReaderSidebar";
import ThemeToggle from "@/components/ThemeToggle";
import { IconBook, IconSearch, IconLock } from "@/components/Icons";
import { slugify } from "@/lib/slug";

export const dynamic = "force-dynamic";

interface Props {
  params: { subject: string };
}

async function getData(subjectSlug: string) {
  const [subject, subjects] = await Promise.all([
    prisma.subject.findUnique({
      where: { slug: subjectSlug },
      include: {
        topics: {
          where: { status: "published" },
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            title: true,
            slug: true,
            status: true,
            publishedAt: true,
            sortOrder: true,
          },
        },
      },
    }),
    prisma.subject.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        topics: {
          where: { status: "published" },
          orderBy: { sortOrder: "asc" },
          select: { id: true, title: true, slug: true, status: true, sortOrder: true },
        },
      },
    }),
  ]);

  if (!subject) return null;
  return { subject, subjects };
}

export async function generateMetadata({ params }: Props) {
  const data = await getData(params.subject);
  if (!data) return { title: "Not Found" };
  return {
    title: data.subject.name,
    description: `Published notes in ${data.subject.name}.`,
  };
}

export default async function SubjectPage({ params }: Props) {
  let data = await getData(params.subject);
  if (!data) {
    const normalizedSubject = slugify(decodeURIComponent(params.subject));
    if (normalizedSubject && normalizedSubject !== params.subject) {
      data = await getData(normalizedSubject);
      if (data) {
        redirect(`/${normalizedSubject}`);
      }
    }
    notFound();
  }

  const { subject, subjects } = data;

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
      <aside className="sidebar">
        <div className="sidebar-head">
          <div className="title">
            <Link href="/" style={{ color: "#fff", textDecoration: "none", display: "flex", alignItems: "center", gap: "8px" }}>
              <IconBook size={18} color="var(--gold)" />
              <span>Notes Studio</span>
            </Link>
          </div>
          <div className="sub">{subject.name}</div>
        </div>
        <ReaderSidebar subjects={subjects} activeSubjectSlug={subject.slug} />
        <div style={{ padding: "10px 12px 16px", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
          <Link href="/search" style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.78rem", color: "#8b93a8", textDecoration: "none", padding: "6px 10px", borderRadius: "6px" }}>
            <IconSearch size={14} /> Search notes
          </Link>
        </div>
      </aside>

      <main style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column" }}>
        <div className="topbar">
          <nav className="crumb">
            <Link href="/" style={{ color: "var(--gold)", textDecoration: "none" }}>Home</Link>
            <span style={{ margin: "0 5px", opacity: 0.5 }}>/</span>
            <span>{subject.name}</span>
          </nav>
          <Link href="/search" className="tbtn" style={{ display: "inline-flex", alignItems: "center", gap: "5px" }} title="Search">
            <IconSearch size={14} />
          </Link>
          <ThemeToggle />
          <Link href="/admin/login" className="tbtn" style={{ display: "inline-flex", alignItems: "center", gap: "5px" }} title="Admin">
            <IconLock size={14} />
          </Link>
        </div>

        <div style={{ maxWidth: "780px", width: "100%", margin: "0 auto", padding: "36px 40px 80px" }}>
          <h1 style={{ margin: "0 0 8px", fontSize: "1.7rem", fontWeight: 700, letterSpacing: "-0.02em" }}>
            {subject.name}
          </h1>
          <p style={{ margin: "0 0 28px", fontSize: "0.88rem", color: "var(--ink-soft)" }}>
            {subject.topics.length} published page{subject.topics.length !== 1 ? "s" : ""}
          </p>

          {subject.topics.length === 0 ? (
            <div style={{
              background: "var(--panel)",
              border: "1px solid var(--line)",
              borderRadius: "var(--radius-lg)",
              padding: "32px",
              textAlign: "center",
              color: "var(--ink-soft)",
            }}>
              No published pages in this subject yet.
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "14px" }}>
              {subject.topics.map((page) => (
                <Link
                  key={page.id}
                  href={`/${subject.slug}/${page.slug}`}
                  className="card"
                  style={{ textDecoration: "none" }}
                >
                  <div style={{ fontSize: "0.95rem", fontWeight: 600, color: "var(--ink)", lineHeight: 1.35 }}>
                    {page.title}
                  </div>
                  {page.publishedAt && (
                    <div style={{ fontSize: "0.72rem", color: "var(--ink-soft)", marginTop: "10px" }}>
                      {new Date(page.publishedAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
