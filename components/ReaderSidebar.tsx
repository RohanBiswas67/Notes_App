"use client";

import { useState } from "react";
import Link from "next/link";

interface Page { id: string; title: string; slug: string; status: string; }
interface Subject { id: string; name: string; slug: string; topics: Page[]; }

interface Props {
  subjects: Subject[];
  activePageId?: string;
  activeSubjectSlug?: string;
}

export default function ReaderSidebar({
  subjects,
  activePageId,
  activeSubjectSlug,
}: Props) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    subjects.forEach((s) => {
      if (s.slug === activeSubjectSlug) {
        init[s.id] = true;
      }
    });
    return init;
  });

  const toggle = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <nav className="sidebar-tree" aria-label="Content navigation">
      {subjects.map((subj) => (
        <div key={subj.id} className="tree-node">
          <div
            className={`tree-row subject ${activeSubjectSlug === subj.slug ? "active" : ""}`}
            onClick={() => toggle(subj.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggle(subj.id);
              }
            }}
          >
            <span className="caret">{expanded[subj.id] ? "▾" : "▸"}</span>
            <span className="name">{subj.name}</span>
          </div>
          {expanded[subj.id] && (
            <div className="tree-children">
              {subj.topics.length === 0 && (
                <div className="tree-empty">No pages</div>
              )}
              {subj.topics
                .filter((p) => p.status === "published")
                .map((page) => (
                  <div key={page.id} className="tree-node">
                    <Link
                      href={`/${subj.slug}/${page.slug}`}
                      className={`tree-row ${activePageId === page.id ? "active" : ""}`}
                    >
                      <span className="caret" style={{ fontSize: "0.5rem" }}>●</span>
                      <span className="name">{page.title}</span>
                    </Link>
                  </div>
                ))}
            </div>
          )}
        </div>
      ))}
    </nav>
  );
}
