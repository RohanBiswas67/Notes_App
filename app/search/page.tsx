"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { IconBook, IconSearch } from "@/components/Icons";
import ThemeToggle from "@/components/ThemeToggle";

interface Result {
  id: string;
  title: string;
  slug: string;
  subject: string;
  subjectSlug: string;
  topicSlug: string;
  excerpt: string;
  tags?: string[];
}

function SearchContent() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") ?? searchParams.get("tag") ?? "";

  const [query, setQuery]       = useState(initialQ);
  const [results, setResults]   = useState<Result[]>([]);
  const [loading, setLoading]   = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError]       = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearched(false);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error("Search request failed");
        }
        const data = await res.json();
        setResults(Array.isArray(data) ? data : []);
        setSearched(true);
      } catch (err) {
        if ((err as { name?: string }).name === "AbortError") return;
        setResults([]);
        setError("Could not search notes right now. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [query]);

  return (
    <div style={{ minHeight: "100vh", background: "var(--paper)" }}>
      {/* Top strip */}
      <div style={{ background: "#182030", padding: "12px 36px", display: "flex", alignItems: "center", gap: "16px" }}>
        <Link href="/" style={{ color: "#8b93a8", textDecoration: "none", fontSize: "0.82rem" }}>← Back</Link>
        <span style={{ color: "#fff", fontWeight: 700, fontSize: "0.95rem", display: "flex", alignItems: "center", gap: "8px", flex: 1 }}>
          <IconBook size={18} color="var(--gold)" /> Notes Studio
        </span>
        <ThemeToggle />
      </div>

      {/* Search container */}
      <div style={{ maxWidth: "600px", margin: "0 auto", padding: "48px 24px" }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, margin: "0 0 6px" }}>Search</h1>
        <p style={{ color: "var(--ink-soft)", margin: "0 0 28px", fontSize: "0.88rem" }}>Search across all published notes and tags</p>

        {/* Input */}
        <div className="search-bar-wrap" style={{ marginBottom: "30px" }}>
          <IconSearch size={16} />
          <input
            id="search-input"
            className="search-input"
            type="search"
            autoFocus
            placeholder="Search by title, content, or #tag..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {/* States */}
        {loading && (
          <div style={{ textAlign: "center", padding: "32px", color: "var(--ink-soft)", fontSize: "0.9rem" }}>Searching...</div>
        )}

        {!loading && error && (
          <div style={{ textAlign: "center", padding: "20px", background: "var(--panel)", borderRadius: "var(--radius-lg)", border: "1px solid var(--danger)", color: "var(--danger)", fontSize: "0.88rem" }}>
            {error}
          </div>
        )}

        {!loading && !error && searched && results.length === 0 && (
          <div style={{ textAlign: "center", padding: "32px", background: "var(--panel)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", color: "var(--ink-soft)" }}>
            No results for <strong>&quot;{query}&quot;</strong>
          </div>
        )}

        {!loading && !error && results.length > 0 && (
          <div>
            <div style={{ fontSize: "0.78rem", color: "var(--ink-soft)", marginBottom: "12px" }}>
              {results.length} result{results.length !== 1 ? "s" : ""}
            </div>
            {results.map((r) => (
              <Link
                key={r.id}
                href={`/${r.subjectSlug}/${r.topicSlug}`}
                style={{ textDecoration: "none", display: "block" }}
              >
                <div className="result-row">
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <span className="pill-muted" style={{
                      fontSize: "0.65rem",
                      padding: "2px 8px",
                      borderRadius: "10px",
                      fontWeight: 500,
                    }}>
                      {r.subject}
                    </span>
                    {r.tags && r.tags.map((t) => (
                      <span key={t} className="badge" style={{ background: "var(--gold-soft)", color: "var(--gold)", border: "1px solid rgba(169,130,47,0.25)" }}>
                        #{t}
                      </span>
                    ))}
                  </div>
                  <div style={{ fontSize: "0.96rem", fontWeight: 600, color: "var(--ink)", marginBottom: "5px" }}>
                    {r.title}
                  </div>
                  {r.excerpt && (
                    <div style={{
                      fontSize: "0.82rem", color: "var(--ink-soft)", lineHeight: 1.55,
                      overflow: "hidden", display: "-webkit-box",
                      WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
                    }}>
                      {r.excerpt.replace(/[#*`$>]/g, "").slice(0, 180)}
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}

        {!query && (
          <div style={{ textAlign: "center", padding: "52px 0", color: "var(--ink-soft)" }}>
            <div style={{ display: "inline-block", marginBottom: "14px" }}><IconSearch size={36} color="var(--gold)" /></div>
            <p style={{ margin: 0, fontSize: "0.9rem" }}>Type to search across titles, notes, and tags</p>
          </div>
        )}
      </div>

      <style>{`
        .result-row {
          border-bottom: 1px solid var(--line);
          padding: 16px 0;
          transition: padding-left 0.15s;
          cursor: pointer;
        }
        .result-row:hover { padding-left: 6px; }
        .result-row:last-child { border-bottom: none; }
      `}</style>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: "100vh", background: "var(--paper)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-soft)" }}>
        Loading search...
      </div>
    }>
      <SearchContent />
    </Suspense>
  );
}
