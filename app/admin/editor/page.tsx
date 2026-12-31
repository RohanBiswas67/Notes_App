"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { signOut } from "next-auth/react";
import Link from "next/link";
import MarkdownPreview from "@/components/MarkdownPreview";

/* ═══════════ Types ═══════════ */
interface Page    { id: string; title: string; slug: string; status: string; sortOrder: number; }
interface Chapter { id: string; name: string; slug: string; pages: Page[]; subjectId: string; }
interface Subject { id: string; name: string; slug: string; chapters: Chapter[]; }

type SaveState = "saved" | "saving" | "error" | "idle";
type ViewMode  = "edit" | "split" | "preview";

const DEFAULT_THEME = { paper: "#faf8f4", ink: "#1c2434", gold: "#a9822f" };

/* ═══════════ Component ═══════════ */
import { IconBook, IconImage, IconTable, IconList, IconCode } from "@/components/Icons";
import ThemeToggle from "@/components/ThemeToggle";



export default function AdminEditorPage() {
  /* ── Tree ── */
  const [subjects, setSubjects]     = useState<Subject[]>([]);
  const [expanded, setExpanded]     = useState<Record<string, boolean>>({});
  const [sidebarOpen, setSidebarOpen] = useState(false);

  /* ── Active page ── */
  const [activePage, setActivePage] = useState<{
    id: string; title: string; chapterId: string;
    subjectSlug: string; chapterSlug: string;
  } | null>(null);
  const [content, setContent]   = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");

  /* ── View ── */
  const [viewMode, setViewMode]       = useState<ViewMode>("split");
  const [showSettings, setShowSettings] = useState(false);
  const [theme, setTheme]             = useState(DEFAULT_THEME);

  /* ── Modal ── */
  const [modal, setModal]       = useState<{ type: string; data?: Record<string, string> } | null>(null);
  const [modalInput, setModalInput] = useState("");
  const [imageModal, setImageModal] = useState<{ url: string; caption: string; width: string } | null>(null);
  const [refPicker, setRefPicker]   = useState<boolean>(false);
  const [refQuery, setRefQuery]     = useState("");
  const [tags, setTags]             = useState<string[]>([]);

  const saveTimer   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  /* ─── Apply theme CSS vars ─── */
  useEffect(() => {
    document.documentElement.style.setProperty("--paper", theme.paper);
    document.documentElement.style.setProperty("--ink",   theme.ink);
    document.documentElement.style.setProperty("--gold",  theme.gold);
  }, [theme]);

  /* ─── Load tree ─── */
  const loadTree = useCallback(async () => {
    const res  = await fetch("/api/subjects");
    const data = await res.json();
    setSubjects(data);
  }, []);

  useEffect(() => { loadTree(); }, [loadTree]);

  /* ─── Select page ─── */
  async function selectPage(
    pageId: string, title: string, chapterId: string,
    subject: Subject, chap: Chapter,
  ) {
    const res = await fetch(`/api/pages/${pageId}`);
    if (!res.ok) return;
    const data = await res.json();
    const md   = data.revisions?.[0]?.contentMd ?? `# ${title}\n\nStart writing here...`;
    setActivePage({ id: pageId, title, chapterId, subjectSlug: subject.slug, chapterSlug: chap.slug });
    setContent(md);
    setTags(data.tags?.map((t: { name: string }) => t.name) ?? []);
    setSaveState("saved");
    setSidebarOpen(false);
  }

  async function updateTags(newTags: string[]) {
    setTags(newTags);
    if (!activePage) return;
    await fetch(`/api/pages/${activePage.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tags: newTags }),
    });
  }

  /* ─── Autosave ─── */
  useEffect(() => {
    if (!activePage || saveState === "idle") return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState("saving");
    saveTimer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/pages/${activePage.id}/autosave`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contentMd: content }),
        });
        setSaveState(res.ok ? "saved" : "error");
      } catch {
        setSaveState("error");
      }
    }, 1500);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content]);

  /* ─── Publish / Unpublish ─── */
  async function publishPage() {
    if (!activePage) return;
    const res = await fetch(`/api/pages/${activePage.id}/publish`, { method: "POST" });
    if (res.ok) { await loadTree(); }
    else alert("Failed to publish.");
  }
  async function unpublishPage() {
    if (!activePage) return;
    await fetch(`/api/pages/${activePage.id}/publish`, { method: "DELETE" });
    await loadTree();
  }

  /* ─── CRUD modal ─── */
  function openModal(type: string, data: Record<string, string> = {}) {
    setModal({ type, data });
    setModalInput(data.name ?? "");
  }

  async function submitModal() {
    if (!modal) return;
    const name = modalInput.trim();
    if (!name) return;
    const H = { "Content-Type": "application/json" };
    if (modal.type === "add-subject") {
      await fetch("/api/subjects", { method: "POST", headers: H, body: JSON.stringify({ name }) });
    } else if (modal.type === "add-chapter" && modal.data?.subjectId) {
      await fetch("/api/chapters", { method: "POST", headers: H, body: JSON.stringify({ name, subjectId: modal.data.subjectId }) });
    } else if (modal.type === "add-page" && modal.data?.chapterId) {
      const res = await fetch("/api/pages", { method: "POST", headers: H, body: JSON.stringify({ title: name, chapterId: modal.data.chapterId }) });
      if (res.ok) {
        const page = await res.json();
        await loadTree();
        for (const s of subjects) {
          for (const c of s.chapters) {
            if (c.id === modal.data.chapterId) { await selectPage(page.id, page.title, c.id, s, c); break; }
          }
        }
      }
    } else if (modal.type === "rename-subject" && modal.data?.id) {
      await fetch(`/api/subjects/${modal.data.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ name }) });
    } else if (modal.type === "rename-chapter" && modal.data?.id) {
      await fetch(`/api/chapters/${modal.data.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ name }) });
    } else if (modal.type === "rename-page" && modal.data?.id) {
      await fetch(`/api/pages/${modal.data.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ title: name }) });
    }
    setModal(null);
    await loadTree();
  }

  async function deleteNode(kind: string, id: string) {
    const label = kind === "subject" ? "subject (and all its chapters + pages)" : kind === "chapter" ? "chapter (and all its pages)" : "page";
    if (!confirm(`Delete this ${label}? Cannot be undone.`)) return;
    if (kind === "subject")  await fetch(`/api/subjects/${id}`, { method: "DELETE" });
    if (kind === "chapter")  await fetch(`/api/chapters/${id}`, { method: "DELETE" });
    if (kind === "page") {
      await fetch(`/api/pages/${id}`, { method: "DELETE" });
      if (activePage?.id === id) { setActivePage(null); setContent(""); }
    }
    await loadTree();
  }

  /* ─── Toolbar ─── */
  function wrapSel(before: string, after: string) {
    const ta = textareaRef.current; if (!ta) return;
    const s = ta.selectionStart, e = ta.selectionEnd;
    const sel = ta.value.slice(s, e);
    const nv  = ta.value.slice(0, s) + before + sel + after + ta.value.slice(e);
    setContent(nv);
    setTimeout(() => { ta.focus(); ta.selectionStart = s + before.length; ta.selectionEnd = s + before.length + sel.length; }, 0);
  }
  function insertLine(prefix: string) {
    const ta = textareaRef.current; if (!ta) return;
    const s = ta.selectionStart;
    const lineStart = ta.value.lastIndexOf("\n", s - 1) + 1;
    const nv = ta.value.slice(0, lineStart) + prefix + ta.value.slice(lineStart);
    setContent(nv);
    setTimeout(() => { ta.focus(); ta.selectionStart = ta.selectionEnd = s + prefix.length; }, 0);
  }

  function insertAtCursor(text: string) {
    const ta = textareaRef.current; if (!ta) return;
    const s = ta.selectionStart, e = ta.selectionEnd;
    const nv = ta.value.slice(0, s) + text + ta.value.slice(e);
    setContent(nv);
    setTimeout(() => { ta.focus(); ta.selectionStart = s + text.length; ta.selectionEnd = s + text.length; }, 0);
  }

  /* ─── Derived ─── */
  const currentPageObj = activePage
    ? subjects.flatMap(s => s.chapters.flatMap(c => c.pages)).find(p => p.id === activePage.id)
    : null;
  const isPublished = currentPageObj?.status === "published";

  /* ── Reference picker: full page tree filtered by search ── */
  const allPages = subjects.flatMap((subj) =>
    subj.chapters.flatMap((chap) =>
      chap.pages.map((pg) => ({
        ...pg,
        subjectSlug: subj.slug,
        subjectName: subj.name,
        chapterSlug: chap.slug,
        chapterName: chap.name,
      }))
    )
  );
  const filteredPages = refQuery
    ? allPages.filter((p) => p.title.toLowerCase().includes(refQuery.toLowerCase()))
    : allPages.slice(0, 100);

  /* ═══════════ Render ═══════════ */
  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>

      {/* ══ SIDEBAR ══ */}
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-head">
          <div className="title">
            <IconBook size={18} color="var(--gold)" />
            <span>Notes Studio</span>
          </div>
          <div className="sub">Subjects → Chapters → Pages</div>
        </div>

        {/* Tree */}
        <div className="sidebar-tree">
          {subjects.length === 0 && <div className="tree-empty">No subjects — add one below</div>}

          {subjects.map(subj => (
            <div key={subj.id} className="tree-node">
              <div className="tree-row subject"
                onClick={() => setExpanded(p => ({ ...p, [subj.id]: !p[subj.id] }))}>
                <span className="caret">{expanded[subj.id] ? "v" : ">"}</span>
                <span className="name">{subj.name}</span>
                <button className="tree-icon-btn" title="Add chapter"
                  onClick={e => { e.stopPropagation(); openModal("add-chapter", { subjectId: subj.id }); }}>+</button>
                <button className="tree-icon-btn" title="Rename"
                  onClick={e => { e.stopPropagation(); openModal("rename-subject", { id: subj.id, name: subj.name }); }}>✎</button>
                <button className="tree-icon-btn" title="Delete"
                  onClick={e => { e.stopPropagation(); deleteNode("subject", subj.id); }}>×</button>
              </div>

              {expanded[subj.id] && (
                <div className="tree-children">
                  {subj.chapters.length === 0 && <div className="tree-empty">No chapters</div>}
                  {subj.chapters.map(chap => (
                    <div key={chap.id} className="tree-node">
                      <div className="tree-row"
                        onClick={() => setExpanded(p => ({ ...p, [chap.id]: !p[chap.id] }))}>
                        <span className="caret">{expanded[chap.id] ? "v" : ">"}</span>
                        <span className="name">{chap.name}</span>
                        <button className="tree-icon-btn" title="Add page"
                          onClick={e => { e.stopPropagation(); openModal("add-page", { chapterId: chap.id }); }}>+</button>
                        <button className="tree-icon-btn" title="Rename"
                          onClick={e => { e.stopPropagation(); openModal("rename-chapter", { id: chap.id, name: chap.name }); }}>✎</button>
                        <button className="tree-icon-btn" title="Delete"
                          onClick={e => { e.stopPropagation(); deleteNode("chapter", chap.id); }}>×</button>
                      </div>

                      {expanded[chap.id] && (
                        <div className="tree-children">
                          {chap.pages.length === 0 && <div className="tree-empty">No pages</div>}
                          {chap.pages.map(page => (
                            <div key={page.id} className="tree-node">
                              <div className={`tree-row ${activePage?.id === page.id ? "active" : ""}`}
                                onClick={() => selectPage(page.id, page.title, chap.id, subj, chap)}>
                                <span className="caret" style={{ fontSize: "0.5rem", opacity: 0.7 }}>
                                  {page.status === "published" ? "●" : "○"}
                                </span>
                                <span className="name">{page.title}</span>
                                <button className="tree-icon-btn" title="Rename"
                                  onClick={e => { e.stopPropagation(); openModal("rename-page", { id: page.id, name: page.title }); }}>✎</button>
                                <button className="tree-icon-btn" title="Delete"
                                  onClick={e => { e.stopPropagation(); deleteNode("page", page.id); }}>×</button>
                              </div>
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
        </div>

        {/* Bottom actions */}
        <div style={{ padding: "10px 12px 16px", borderTop: "1px solid rgba(255,255,255,0.07)", display: "flex", flexDirection: "column", gap: "4px" }}>
          <button onClick={() => openModal("add-subject")} style={{
            padding: "8px 10px", borderRadius: "6px", border: "1px dashed rgba(255,255,255,0.25)",
            background: "transparent", color: "#c3c9d8", fontSize: "0.8rem", cursor: "pointer",
            textAlign: "left", width: "100%",
          }}>+ New subject</button>
          <Link href="/" style={{ fontSize: "0.75rem", color: "#8b93a8", textDecoration: "none", padding: "5px 10px", borderRadius: "6px", display: "block" }}>
            View reader site
          </Link>
          <button onClick={() => signOut({ callbackUrl: "/" })} style={{
            background: "transparent", border: "none", color: "#8b93a8", fontSize: "0.75rem",
            cursor: "pointer", textAlign: "left", padding: "5px 10px", borderRadius: "6px",
          }}>Sign out</button>
        </div>
      </aside>

      {/* ══ MAIN PANE ══ */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>

        {/* Topbar */}
        <div className="topbar">
          {/* Hamburger (mobile) */}
          <button className="menu-btn" onClick={() => setSidebarOpen(v => !v)} style={{
            display: "none", background: "none", border: "1px solid var(--line)",
            borderRadius: "6px", padding: "6px 10px", cursor: "pointer", fontSize: "1rem",
          }}>☰</button>

          <div className="crumb">
            {activePage
              ? `${activePage.subjectSlug} / ${activePage.chapterSlug} / ${activePage.title}`
              : "No page selected"}
          </div>

          <span className="badge badge-admin">Admin</span>

          {activePage && (
            <>
              {/* Save pill */}
              <span className={`save-pill ${saveState === "saving" ? "saving" : saveState === "error" ? "error" : "saved"}`}>
                {saveState === "saving" ? "saving..." : saveState === "error" ? "save failed" : "saved"}
              </span>

              {/* Theme settings button */}
              <button className="tbtn" title="Theme colors"
                onClick={() => setShowSettings(v => !v)} style={{ fontSize: "0.82rem" }}>Theme</button>

              <ThemeToggle />

              {/* Publish */}
              {isPublished
                ? <button className="tbtn" onClick={unpublishPage} style={{ color: "var(--ink-soft)" }}>Unpublish</button>
                : <button className="tbtn" onClick={publishPage}
                    style={{ background: "var(--gold)", color: "#fff", border: "1px solid var(--gold)" }}>Publish</button>
              }

              {/* History */}
              <Link href={`/admin/pages/${activePage.id}/history`} className="tbtn" title="Revision history">History</Link>
            </>
          )}
        </div>

        {/* Settings / theme panel */}
        {activePage && showSettings && (
          <div className="settings-panel fade-in">
            <div className="settings-row">
              <label>Page background</label>
              <input type="color" value={theme.paper}
                onInput={e => setTheme(t => ({ ...t, paper: (e.target as HTMLInputElement).value }))} />
            </div>
            <div className="settings-row">
              <label>Sidebar / ink</label>
              <input type="color" value={theme.ink}
                onInput={e => setTheme(t => ({ ...t, ink: (e.target as HTMLInputElement).value }))} />
            </div>
            <div className="settings-row">
              <label>Accent color</label>
              <input type="color" value={theme.gold}
                onInput={e => setTheme(t => ({ ...t, gold: (e.target as HTMLInputElement).value }))} />
            </div>
            <button className="tbtn" onClick={() => setTheme(DEFAULT_THEME)}>Reset to default</button>

            <div className="settings-row" style={{ flex: "1 1 100%", borderTop: "1px solid var(--line)", paddingTop: "10px", marginTop: "4px" }}>
              <label style={{ fontWeight: 600 }}>Page Tags:</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
                {tags.map((t, i) => (
                  <span key={i} className="badge" style={{ background: "var(--gold-soft)", color: "var(--gold)", border: "1px solid rgba(169,130,47,0.3)", padding: "3px 8px" }}>
                    #{t}
                    <button onClick={() => updateTags(tags.filter((_, idx) => idx !== i))} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", marginLeft: "6px", padding: 0 }}>×</button>
                  </span>
                ))}
                <input
                  type="text"
                  placeholder="+ Add tag (Enter)"
                  className="tbtn"
                  style={{ width: "140px", padding: "4px 8px" }}
                  onKeyDown={e => {
                    if (e.key === "Enter" && e.currentTarget.value.trim()) {
                      const val = e.currentTarget.value.trim().toLowerCase().replace(/^#/, "");
                      if (!tags.includes(val)) updateTags([...tags, val]);
                      e.currentTarget.value = "";
                    }
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Markdown toolbar */}
        {activePage && (
          <div className="editor-toolbar">
            <button className="tbtn" onClick={() => wrapSel("**", "**")}><b>B</b></button>
            <button className="tbtn" onClick={() => wrapSel("*", "*")}><i>I</i></button>
            <button className="tbtn" onClick={() => insertLine("## ")}>H2</button>
            <button className="tbtn" onClick={() => insertLine("### ")}>H3</button>
            <button className="tbtn" onClick={() => insertLine("- ")}>• List</button>
            <button className="tbtn" onClick={() => insertLine("> ")}>Quote</button>
            <button className="tbtn" onClick={() => wrapSel("$", "$")}>Inline math</button>
            <button className="tbtn" onClick={() => insertLine("$$  $$")}>Block math</button>
            <button className="tbtn" onClick={() => wrapSel("[", "](https://)")}>Link</button>
            <button className="tbtn" onClick={() => setRefPicker(true)}>[[Ref]]</button>
            
            {/* New Advanced Buttons */}
            <button className="tbtn" onClick={() => setImageModal({ url: "", caption: "", width: "100%" })} style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <IconImage size={13} /> Image
            </button>
            <button className="tbtn" onClick={() => insertLine("\n| Header | Header |\n|--------|--------|\n| Cell   | Cell   |\n")}>Table</button>
            <button className="tbtn" onClick={() => insertLine("\n\\begin{itemize}\n  \\item \n\\end{itemize}\n")}>Itemize</button>
            <button className="tbtn" onClick={() => insertLine("\n\\begin{enumerate}\n  \\item \n\\end{enumerate}\n")}>Enum</button>
            <button className="tbtn" onClick={() => insertLine("\n\\begin{algorithm}\n\\caption{My Algorithm}\n1: Initialization\n2: \\textbf{for} each item \\textbf{do}\n3:   process\n4: \\textbf{end for}\n\\end{algorithm}\n")}>Algorithm</button>

            <div className="view-toggle">
              <button className={`tbtn ${viewMode === "edit" ? "on" : ""}`} onClick={() => setViewMode("edit")}>Edit</button>
              <button className={`tbtn ${viewMode === "split" ? "on" : ""}`} onClick={() => setViewMode("split")}>Split</button>
              <button className={`tbtn ${viewMode === "preview" ? "on" : ""}`} onClick={() => setViewMode("preview")}>Preview</button>
            </div>
          </div>
        )}

        {/* Workspace */}
        <div className="workspace">
          {!activePage ? (
            /* Welcome */
            <div style={{
              flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
              flexDirection: "column", color: "var(--ink-soft)", padding: "40px", textAlign: "center",
            }}>
              <div style={{ marginBottom: "14px" }}>
                <IconBook size={40} color="var(--gold)" />
              </div>
              <h2 style={{ margin: "0 0 6px", color: "var(--ink)", fontWeight: 600 }}>
                Pick or create a page to start writing
              </h2>
              <p style={{ margin: "0 0 20px", fontSize: "0.9rem" }}>
                Everything you type saves automatically.
              </p>
              <div style={{
                maxWidth: "360px", fontSize: "0.82rem", textAlign: "left",
                background: "#fff", border: "1px solid var(--line)", borderRadius: "8px", padding: "14px 16px",
              }}>
                <strong>Syntax cheatsheet</strong><br /><br />
                <code># </code> / <code>## </code> / <code>### </code> - headers<br />
                <code>**bold**</code>, <code>*italic*</code>, <code>`code`</code><br />
                <code>- item</code> or <code>1. item</code> - lists<br />
                <code>&gt; quote</code> - blockquote<br />
                <code>[text](url)</code> - link<br />
                <code>![alt](url)</code> - image<br />
                <code>$x^2$</code> - inline math<br />
                <code>$$ \int_0^1 x\,dx $$</code> - block math<br />
                <code>[[subject/chapter/page|Label]]</code> - internal link
              </div>
            </div>

          ) : (
            <>
              {(viewMode === "edit" || viewMode === "split") && (
                <div className="editor-pane">
                  <textarea
                    ref={textareaRef}
                    className="editor-textarea"
                    value={content}
                    onChange={e => setContent(e.target.value)}
                    placeholder="Start writing in Markdown..."
                    spellCheck={false}
                  />
                </div>
              )}
              {(viewMode === "preview" || viewMode === "split") && (
                <div className="preview-pane">
                  <MarkdownPreview markdown={content} />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ══ MODAL ══ */}
      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 18px", fontSize: "1.05rem", fontWeight: 700 }}>
              {modal.type === "add-subject"    && "New Subject"}
              {modal.type === "add-chapter"    && "New Chapter"}
              {modal.type === "add-page"       && "New Page"}
              {modal.type === "rename-subject" && "Rename Subject"}
              {modal.type === "rename-chapter" && "Rename Chapter"}
              {modal.type === "rename-page"    && "Rename Page"}
            </h2>
            <input
              autoFocus
              className="modal-input"
              type="text"
              value={modalInput}
              onChange={e => setModalInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && submitModal()}
              placeholder={modal.type.includes("page") ? "Page title" : modal.type.includes("chapter") ? "Chapter name" : "Subject name"}
              style={{ marginBottom: "18px" }}
            />
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button className="tbtn" onClick={() => setModal(null)}>Cancel</button>
              <button className="tbtn" onClick={submitModal}
                style={{ background: "var(--ink)", color: "#fff", border: "1px solid var(--ink)" }}>
                {modal.type.startsWith("rename") ? "Rename" : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ IMAGE MODAL ══ */}
      {imageModal && (
        <div className="modal-overlay" onClick={() => setImageModal(null)}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 18px", fontSize: "1.05rem", fontWeight: 700 }}>Insert Image</h2>
            
            <label style={{ fontSize: "0.8rem", fontWeight: 500, display: "block", marginBottom: "5px" }}>Image URL</label>
            <input className="modal-input" type="text" value={imageModal.url}
              onChange={e => setImageModal({ ...imageModal, url: e.target.value })}
              placeholder="https://..." style={{ marginBottom: "14px" }} autoFocus />

            <label style={{ fontSize: "0.8rem", fontWeight: 500, display: "block", marginBottom: "5px" }}>Caption (optional)</label>
            <input className="modal-input" type="text" value={imageModal.caption}
              onChange={e => setImageModal({ ...imageModal, caption: e.target.value })}
              placeholder="Figure 1: Description" style={{ marginBottom: "14px" }} />

            <label style={{ fontSize: "0.8rem", fontWeight: 500, display: "block", marginBottom: "5px" }}>Width (e.g., 50%, 100%, 400px)</label>
            <input className="modal-input" type="text" value={imageModal.width}
              onChange={e => setImageModal({ ...imageModal, width: e.target.value })}
              placeholder="100%" style={{ marginBottom: "20px" }} />

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button className="tbtn" onClick={() => setImageModal(null)}>Cancel</button>
              <button className="tbtn" onClick={() => {
                if (!imageModal.url) return;
                let html = `\n<figure>\n  <img src="${imageModal.url}" style="width: ${imageModal.width}; max-width: 100%;" />`;
                if (imageModal.caption) html += `\n  <figcaption>${imageModal.caption}</figcaption>`;
                html += `\n</figure>\n`;
                insertLine(html);
                setImageModal(null);
              }} style={{ background: "var(--ink)", color: "#fff", border: "1px solid var(--ink)" }}>
                Insert
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ REFERENCE PICKER ══ */}
      {activePage && refPicker && (
        <div className="modal-overlay" onClick={() => setRefPicker(false)}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 12px", fontSize: "1.05rem", fontWeight: 700 }}>Add Reference</h2>
            <input
              autoFocus
              className="modal-input"
              type="text"
              value={refQuery}
              onChange={e => setRefQuery(e.target.value)}
              placeholder="Search page title..."
              style={{ marginBottom: "12px", width: "100%" }}
            />
            <div style={{ maxHeight: "300px", overflowY: "auto", border: "1px solid var(--line)", borderRadius: "6px" }}>
              {filteredPages.length === 0 ? (
                <div style={{ padding: "10px", color: "var(--ink-soft)" }}>No matching pages</div>
              ) : (
                filteredPages.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      insertAtCursor(`[[${p.subjectSlug}/${p.chapterSlug}/${p.slug}|${p.title}]]`);
                      setRefPicker(false);
                      setRefQuery("");
                    }}
                    style={{
                      display: "block", width: "100%", textAlign: "left", padding: "8px 12px",
                      background: "none", border: "none", borderBottom: "1px solid var(--line)",
                      color: "var(--ink)", cursor: "pointer", fontSize: "0.85rem",
                    }}
                  >
                    <div style={{ fontWeight: 600 }}>{p.title}</div>
                    <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)" }}>
                      {p.subjectName} / {p.chapterName}
                    </div>
                  </button>
                ))
              )}
            </div>
            <div style={{ marginTop: "12px", display: "flex", justifyContent: "flex-end" }}>
              <button className="tbtn" onClick={() => setRefPicker(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
