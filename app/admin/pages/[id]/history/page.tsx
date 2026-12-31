"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";

interface Revision {
  id: string;
  contentMd: string;
  isAutosave: boolean;
  createdAt: string;
  author: { email: string };
}

export default function RevisionHistoryPage() {
  const params = useParams();
  const router = useRouter();
  const pageId = params.id as string;

  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [preview, setPreview]     = useState<string | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch(`/api/pages/${pageId}/history`)
      .then(async (r) => {
        if (!r.ok) {
          throw new Error(r.status === 404 ? "Page not found." : "Failed to load revision history.");
        }
        const data = await r.json();
        if (active) setRevisions(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load revision history.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pageId]);

  async function restore(revisionId: string) {
    if (!confirm("Restore this revision? The current content will be replaced.")) return;
    setRestoring(revisionId);
    try {
      const res = await fetch(`/api/pages/${pageId}/history`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revisionId }),
      });
      if (res.ok) {
        alert("Revision restored! Head back to the editor.");
        router.push("/admin/editor");
      } else {
        alert("Failed to restore revision.");
      }
    } catch {
      alert("Network error while restoring revision.");
    } finally {
      setRestoring(null);
    }
  }

  function formatDate(iso: string) {
    const d = new Date(iso);
    return d.toLocaleString("en-US", {
      month: "short", day: "numeric", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--paper)" }}>
      {/* Top bar */}
      <div className="topbar">
        <Link href="/admin/editor" className="btn btn-outline btn-sm">Back to editor</Link>
        <span style={{ flex: 1, fontWeight: 600, fontSize: "0.95rem", paddingLeft: "12px" }}>
          Revision History
        </span>
        <ThemeToggle />
        <span className="badge badge-admin">Admin</span>
      </div>

      <div style={{ maxWidth: "720px", margin: "0 auto", padding: "32px 24px" }}>
        <h1 style={{ fontSize: "1.4rem", fontWeight: 700, margin: "0 0 6px" }}>Revision History</h1>
        <p style={{ color: "var(--ink-soft)", margin: "0 0 28px", fontSize: "0.85rem" }}>
          Every save creates a revision. Click &ldquo;Restore&rdquo; to roll back to any previous version.
        </p>

        {loading && <p style={{ color: "var(--ink-soft)" }}>Loading...</p>}

        {!loading && error && (
          <div style={{ textAlign: "center", padding: "24px", background: "var(--panel)", borderRadius: "10px", border: "1px solid var(--danger)", color: "var(--danger)" }}>
            {error}
          </div>
        )}

        {!loading && !error && revisions.length === 0 && (
          <div style={{ textAlign: "center", padding: "40px", background: "var(--panel)", borderRadius: "10px", border: "1px solid var(--line)" }}>
            <p style={{ color: "var(--ink-soft)" }}>No revisions found.</p>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {revisions.map((rev, idx) => {
            const email = rev.author?.email ?? "";
            const initial = email ? email[0].toUpperCase() : "?";
            return (
              <div
                key={rev.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "14px",
                  padding: "16px 20px",
                  background: "var(--panel)",
                  border: "1px solid var(--line)",
                  borderRadius: "10px",
                  opacity: idx > 0 && rev.isAutosave ? 0.75 : 1,
                }}
              >
                <div
                  style={{
                    width: "32px",
                    height: "32px",
                    borderRadius: "50%",
                    background: idx === 0 ? "var(--gold)" : "var(--line)",
                    flexShrink: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "0.78rem",
                    fontWeight: 700,
                    color: idx === 0 ? "#fff" : "var(--ink-soft)",
                  }}
                >
                  {initial}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--ink)" }}>
                    {idx === 0 ? "Current version" : rev.isAutosave ? "Autosave" : "Manual save"}
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)", marginTop: "2px" }}>
                    {formatDate(rev.createdAt)} | {email || "Unknown"}
                  </div>
                </div>

                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={() => setPreview(preview === rev.id ? null : rev.id)}
                  >
                    {preview === rev.id ? "Close" : "Preview"}
                  </button>
                  {idx === 0 ? (
                    <span className="badge badge-published">Current</span>
                  ) : (
                    <button
                      className="btn btn-primary btn-sm"
                      disabled={restoring === rev.id}
                      onClick={() => restore(rev.id)}
                    >
                      {restoring === rev.id ? "Restoring..." : "Restore"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Inline preview */}
        {preview && (() => {
          const rev = revisions.find((r) => r.id === preview);
          if (!rev) return null;
          return (
            <div
              style={{
                marginTop: "24px",
                background: "var(--panel)",
                border: "1px solid var(--gold)",
                borderRadius: "10px",
                padding: "24px 28px",
              }}
            >
              <div style={{ fontSize: "0.72rem", fontWeight: 600, color: "var(--gold)", marginBottom: "16px", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Preview | {formatDate(rev.createdAt)}
              </div>

              <pre
                style={{
                  fontFamily: "'SF Mono', 'Fira Code', monospace",
                  fontSize: "0.82rem",
                  lineHeight: 1.65,
                  color: "var(--ink-soft)",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  margin: 0,
                  maxHeight: "400px",
                  overflowY: "auto",
                }}
              >
                {rev.contentMd}
              </pre>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
