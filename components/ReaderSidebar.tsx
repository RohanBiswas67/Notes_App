"use client";

import { useState } from "react";
import Link from "next/link";

interface Page { id: string; title: string; slug: string; status: string; }
interface Chapter { id: string; name: string; slug: string; pages: Page[]; }
interface Subject { id: string; name: string; slug: string; chapters: Chapter[]; }

interface Props {
  subjects: Subject[];
  activePageId?: string;
  activeSubjectSlug?: string;
  activeChapterSlug?: string;
}

export default function ReaderSidebar({
  subjects,
  activeSubjectSlug,
  activeChapterSlug,
}: Props) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    subjects.forEach((s) => {
      if (s.slug === activeSubjectSlug) {
        init[s.id] = true;
        s.chapters.forEach((c) => {
          if (c.slug === activeChapterSlug) init[c.id] = true;
        });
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
            onKeyDown={(e) => e.key === "Enter" && toggle(subj.id)}
          >
            <span className="caret">{expanded[subj.id] ? "▾" : "▸"}</span>
            <span className="name">{subj.name}</span>
          </div>
          {expanded[subj.id] && (
            <div className="tree-children">
              {subj.chapters.length === 0 && (
                <div className="tree-empty">No chapters</div>
              )}
              {subj.chapters.map((chap) => (
                <div key={chap.id} className="tree-node">
                  <div
                    className={`tree-row ${activeChapterSlug === chap.slug ? "active" : ""}`}
                    onClick={() => toggle(chap.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && toggle(chap.id)}
                  >
                    <span className="caret">{expanded[chap.id] ? "▾" : "▸"}</span>
                    <span className="name">{chap.name}</span>
                  </div>
                  {expanded[chap.id] && (
                    <div className="tree-children">
                      {chap.pages.filter((p) => p.status === "published").length === 0 && (
                        <div className="tree-empty">No pages</div>
                      )}
                      {chap.pages
                        .filter((p) => p.status === "published")
                        .map((page) => (
                          <div key={page.id} className="tree-node">
                            <Link
                              href={`/${subj.slug}/${chap.slug}/${page.slug}`}
                              className={`tree-row`}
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
            </div>
          )}
        </div>
      ))}
    </nav>
  );
}
