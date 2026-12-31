"use client";

import { useEffect, useRef, useState } from "react";
import { IconList, IconClose } from "@/components/Icons";

interface Heading { id: string; text: string; level: number; }

interface Props { contentSelector?: string; }

function getReadableHeadingText(node: Element): string {
  const clone = node.cloneNode(true) as Element;
  // Remove hidden MathML duplicates so headings with math aren't repeated
  clone.querySelectorAll(".katex-mathml").forEach((el) => el.remove());
  return (clone.textContent ?? "").trim();
}

export default function TableOfContents({ contentSelector = ".prose" }: Props) {
  const [headings, setHeadings]   = useState<Heading[]>([]);
  const [activeId, setActiveId]   = useState<string>("");
  const [collapsed, setCollapsed] = useState(false);
  const observerRef = useRef<IntersectionObserver | null>(null);

  /* ── Parse headings from rendered prose ── */
  useEffect(() => {
    const el = document.querySelector(contentSelector);
    if (!el) return;

    const nodes = el.querySelectorAll("h2, h3");
    const parsed: Heading[] = [];
    const seenIds = new Map<string, number>();

    nodes.forEach((node, idx) => {
      const text = getReadableHeadingText(node);
      let baseId = node.id;
      if (!baseId) {
        baseId =
          text
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "") || `heading-${idx}`;
      }

      const count = seenIds.get(baseId) ?? 0;
      seenIds.set(baseId, count + 1);
      const uniqueId = count === 0 ? baseId : `${baseId}-${count + 1}`;
      node.id = uniqueId;

      parsed.push({
        id: uniqueId,
        text,
        level: parseInt(node.tagName[1], 10),
      });
    });

    setHeadings(parsed);
    if (parsed.length > 0) setActiveId(parsed[0].id);
  }, [contentSelector]);

  /* ── IntersectionObserver for active heading ── */
  useEffect(() => {
    if (headings.length === 0) return;

    if (observerRef.current) observerRef.current.disconnect();

    observerRef.current = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) setActiveId(visible[0].target.id);
      },
      { rootMargin: "-10% 0px -80% 0px", threshold: 0 }
    );

    headings.forEach((h) => {
      const el = document.getElementById(h.id);
      if (el) observerRef.current!.observe(el);
    });

    return () => observerRef.current?.disconnect();
  }, [headings]);

  if (headings.length < 2) return null;

  return (
    <nav aria-label="Table of contents" style={{
      width: collapsed ? "32px" : "200px",
      flexShrink: 0,
      transition: "width 0.22s ease",
      position: "sticky",
      top: "52px",
      height: "calc(100vh - 52px)",
      overflowY: "auto",
      overflowX: "hidden",
      borderLeft: "1px solid var(--line)",
      background: "var(--panel)",
      padding: collapsed ? "14px 4px" : "20px 0 20px 0",
      display: "flex",
      flexDirection: "column",
    }}>
      <button
        onClick={() => setCollapsed((v) => !v)}
        title={collapsed ? "Expand contents" : "Collapse contents"}
        style={{
          background: "none", border: "none", cursor: "pointer",
          color: "var(--ink-soft)", fontSize: "0.72rem", fontWeight: 600,
          display: "flex", alignItems: "center", gap: "6px",
          padding: collapsed ? "2px 4px" : "0 16px 12px",
          marginBottom: collapsed ? 0 : "4px",
          whiteSpace: "nowrap",
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          borderBottom: collapsed ? "none" : "1px solid var(--line)",
          paddingBottom: collapsed ? undefined : "12px",
          width: "100%",
        }}
      >
        {collapsed ? <IconList size={16} /> : (
          <>
            <span>On this page</span>
            <span style={{ marginLeft: "auto", display: "flex", alignItems: "center" }}><IconClose size={13} /></span>
          </>
        )}
      </button>

      {!collapsed && (
        <ol style={{ listStyle: "none", margin: "8px 0 0", padding: 0 }}>
          {headings.map((h) => (
            <li key={h.id}>
              <a
                href={`#${h.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(h.id)?.scrollIntoView({ behavior: "smooth" });
                  setActiveId(h.id);
                }}
                style={{
                  padding: h.level === 2 ? "5px 14px 5px 14px" : "4px 14px 4px 26px",
                  fontSize: h.level === 2 ? "0.78rem" : "0.74rem",
                  fontWeight: h.level === 2 ? 600 : 400,
                  color: activeId === h.id ? "var(--gold)" : "var(--ink-soft)",
                  textDecoration: "none",
                  borderLeft: activeId === h.id ? "2px solid var(--gold)" : "2px solid transparent",
                  lineHeight: 1.45,
                  transition: "color 0.15s, border-color 0.15s",
                  wordBreak: "break-word",
                  overflow: "hidden",
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                } as React.CSSProperties}
              >
                {h.text}
              </a>
            </li>
          ))}
        </ol>
      )}
    </nav>
  );
}
