import Link from "next/link";
import { IconBook, IconSearch } from "@/components/Icons";

export default function NotFound() {
  return (
    <div style={{
      minHeight: "100vh",
      background: "var(--paper)",
      color: "var(--ink)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "24px",
    }}>
      <div style={{
        maxWidth: "420px",
        width: "100%",
        background: "var(--panel)",
        border: "1px solid var(--line)",
        borderRadius: "var(--radius-lg)",
        padding: "36px 32px",
        textAlign: "center",
        boxShadow: "var(--shadow-card)",
      }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: "14px" }}>
          <IconBook size={32} color="var(--gold)" />
        </div>
        <div style={{ fontSize: "2.4rem", fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1 }}>
          404
        </div>
        <h1 style={{ fontSize: "1.1rem", fontWeight: 600, margin: "10px 0 8px" }}>
          Page not found
        </h1>
        <p style={{ fontSize: "0.86rem", color: "var(--ink-soft)", margin: "0 0 24px", lineHeight: 1.55 }}>
          This note may have been moved, unpublished, or the URL slug may differ from the page title.
        </p>
        <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
          <Link href="/" className="btn btn-primary">
            Back to home
          </Link>
          <Link href="/search" className="btn btn-outline">
            <IconSearch size={14} /> Search notes
          </Link>
        </div>
      </div>
    </div>
  );
}
