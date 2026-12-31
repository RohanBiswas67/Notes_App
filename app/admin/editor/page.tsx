"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { signOut } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import MarkdownPreview from "@/components/MarkdownPreview";
import { IconBook, IconImage } from "@/components/Icons";
import ThemeToggle from "@/components/ThemeToggle";

/* ═══════════ Types ═══════════ */
interface Page    { id: string; title: string; slug: string; status: string; sortOrder: number; subjectId: string; }
interface Subject { id: string; name: string; slug: string; topics: Page[]; }
interface CustomTheme { paper: string; ink: string; gold: string; }

type SaveState = "saved" | "saving" | "error" | "idle";
type ViewMode  = "edit" | "split" | "preview";

const DEFAULT_THEME: CustomTheme = { paper: "#faf8f4", ink: "#1c2434", gold: "#a9822f" };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c] ?? c));
}

function sanitizeImageWidth(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d+(?:\.\d+)?(?:px|%|em|rem|vw)$/i.test(trimmed) || trimmed.toLowerCase() === "auto") {
    return trimmed;
  }
  return "100%";
}

/* ═══════════ Component ═══════════ */
export default function AdminEditorPage() {
  const router = useRouter();

  /* ── Tree ── */
  const [subjects, setSubjects]       = useState<Subject[]>([]);
  const [expanded, setExpanded]       = useState<Record<string, boolean>>({});
  const [sidebarOpen, setSidebarOpen] = useState(false);

  /* ── Active page ── */
  const [activePage, setActivePage] = useState<{
    id: string;
    title: string;
    slug: string;
    subjectId: string;
    subjectSlug: string;
    subjectName: string;
  } | null>(null);
  const [content, setContent]     = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [publishing, setPublishing] = useState(false);

  /* ── View ── */
  const [viewMode, setViewMode]         = useState<ViewMode>("split");
  const [showSettings, setShowSettings] = useState(false);
  const [customTheme, setCustomTheme]   = useState<CustomTheme | null>(null);

  /* ── Modal ── */
  const [modal, setModal]           = useState<{ type: string; data?: Record<string, string> } | null>(null);
  const [modalInput, setModalInput] = useState("");
  const [imageModal, setImageModal] = useState<{ url: string; caption: string; width: string } | null>(null);
  const [refPicker, setRefPicker]   = useState<boolean>(false);
  const [refQuery, setRefQuery]     = useState("");
  const [tags, setTags]             = useState<string[]>([]);
  const [tagInput, setTagInput]     = useState("");

  const saveTimer           = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef         = useRef<HTMLTextAreaElement>(null);
  const contentRef          = useRef("");
  const lastSavedContentRef = useRef("");
  const activePageIdRef     = useRef<string | null>(null);

  contentRef.current = content;
  activePageIdRef.current = activePage?.id ?? null;

  /* ─── Apply custom theme CSS vars only when user explicitly overrides ─── */
  useEffect(() => {
    const root = document.documentElement.style;
    if (!customTheme) {
      root.removeProperty("--paper");
      root.removeProperty("--ink");
      root.removeProperty("--gold");
      return;
    }
    root.setProperty("--paper", customTheme.paper);
    root.setProperty("--ink",   customTheme.ink);
    root.setProperty("--gold",  customTheme.gold);
  }, [customTheme]);

  /* ─── Clean up inline theme vars & autosave timer on unmount ─── */
  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      const root = document.documentElement.style;
      root.removeProperty("--paper");
      root.removeProperty("--ink");
      root.removeProperty("--gold");
    };
  }, []);

  /* ─── Load tree ─── */
  const loadTree = useCallback(async (): Promise<Subject[] | null> => {
    try {
      const res = await fetch("/api/subjects");
      if (!res.ok) return null;
      const data = await res.json();
      if (!Array.isArray(data)) return null;
      setSubjects(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => { loadTree(); }, [loadTree]);

  /* ─── Save helper (flushes pending autosave immediately) ─── */
  const flushSave = useCallback(async (pageIdOverride?: string): Promise<boolean> => {
    const pageId = pageIdOverride ?? activePageIdRef.current;
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    if (!pageId) return true;
    const current = contentRef.current;
    if (current === lastSavedContentRef.current) return true;

    setSaveState("saving");
    try {
      const res = await fetch(`/api/pages/${pageId}/autosave`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentMd: current }),
      });
      if (res.ok) {
        if (activePageIdRef.current === pageId && contentRef.current === current) {
          lastSavedContentRef.current = current;
          setSaveState("saved");
        }
        return true;
      }
      if (activePageIdRef.current === pageId) setSaveState("error");
      return false;
    } catch {
      if (activePageIdRef.current === pageId) setSaveState("error");
      return false;
    }
  }, []);

  /* ─── Select page ── */
  async function selectPage(
    pageId: string,
    title: string,
    subjectId: string,
    subject: Subject,
  ) {
    if (activePage && activePage.id !== pageId) {
      await flushSave(activePage.id);
    }

    try {
      const res = await fetch(`/api/pages/${pageId}`);
      if (!res.ok) {
        alert("Failed to load page.");
        return;
      }
      const data = await res.json();
      const md   = data.revisions?.[0]?.contentMd ?? `# ${title}\n\nStart writing here...`;
      lastSavedContentRef.current = md;
      setActivePage({
        id: pageId,
        title: data.title ?? title,
        slug: data.slug ?? "",
        subjectId,
        subjectSlug: subject.slug,
        subjectName: subject.name,
      });
      setContent(md);
      setTags(data.tags?.map((t: { name: string }) => t.name) ?? []);
      setTagInput("");
      setSaveState("saved");
      setSidebarOpen(false);
    } catch {
      alert("Network error while loading page.");
    }
  }

  async function updateTags(newTags: string[]) {
    const prev = tags;
    setTags(newTags);
    if (!activePage) return;
    try {
      const res = await fetch(`/api/pages/${activePage.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tags: newTags }),
      });
      if (!res.ok) {
        setTags(prev);
        alert("Failed to update tags.");
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.tags)) {
        setTags(data.tags.map((t: { name: string }) => t.name));
      }
    } catch {
      setTags(prev);
      alert("Network error while updating tags.");
    }
  }

  /* ─── Autosave (only when content actually differs from last saved) ─── */
  useEffect(() => {
    const pageId = activePage?.id;
    if (!pageId) return;
    if (content === lastSavedContentRef.current) return;

    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState("saving");
    const pendingContent = content;

    saveTimer.current = setTimeout(async () => {
      saveTimer.current = null;
      try {
        const res = await fetch(`/api/pages/${pageId}/autosave`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contentMd: pendingContent }),
        });
        if (res.ok) {
          if (activePageIdRef.current === pageId && contentRef.current === pendingContent) {
            lastSavedContentRef.current = pendingContent;
            setSaveState("saved");
          }
        } else if (activePageIdRef.current === pageId) {
          setSaveState("error");
        }
      } catch {
        if (activePageIdRef.current === pageId) setSaveState("error");
      }
    }, 1500);
  }, [content, activePage?.id]);

  /* ─── Publish / Unpublish / History ─── */
  async function publishPage() {
    if (!activePage || publishing) return;
    setPublishing(true);
    try {
      const saved = await flushSave(activePage.id);
      if (!saved) {
        alert("Could not save latest changes before publishing.");
        return;
      }
      const res = await fetch(`/api/pages/${activePage.id}/publish`, { method: "POST" });
      if (res.ok) {
        await loadTree();
      } else {
        alert("Failed to publish.");
      }
    } catch {
      alert("Network error while publishing.");
    } finally {
      setPublishing(false);
    }
  }

  async function unpublishPage() {
    if (!activePage) return;
    try {
      const res = await fetch(`/api/pages/${activePage.id}/publish`, { method: "DELETE" });
      if (!res.ok) {
        alert("Failed to unpublish.");
        return;
      }
      await loadTree();
    } catch {
      alert("Network error while unpublishing.");
    }
  }

  async function openHistory() {
    if (!activePage) return;
    await flushSave(activePage.id);
    router.push(`/admin/pages/${activePage.id}/history`);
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
    try {
      if (modal.type === "add-subject") {
        const res = await fetch("/api/subjects", { method: "POST", headers: H, body: JSON.stringify({ name }) });
        if (!res.ok) { alert("Failed to create subject."); return; }
        await loadTree();
      } else if (modal.type === "add-page" && modal.data?.subjectId) {
        const subjectId = modal.data.subjectId;
        const res = await fetch("/api/pages", { method: "POST", headers: H, body: JSON.stringify({ title: name, subjectId }) });
        if (!res.ok) { alert("Failed to create page."); return; }
        const page = await res.json();
        setExpanded((p) => ({ ...p, [subjectId]: true }));
        const freshSubjects = (await loadTree()) ?? subjects;
        const targetSubject = freshSubjects.find((s) => s.id === subjectId);
        if (targetSubject) {
          await selectPage(page.id, page.title, targetSubject.id, targetSubject);
        }
      } else if (modal.type === "rename-subject" && modal.data?.id) {
        const res = await fetch(`/api/subjects/${modal.data.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ name }) });
        if (!res.ok) { alert("Failed to rename subject."); return; }
        if (activePage?.subjectId === modal.data.id) {
          setActivePage((p) => (p ? { ...p, subjectName: name } : p));
        }
        await loadTree();
      } else if (modal.type === "rename-page" && modal.data?.id) {
        const res = await fetch(`/api/pages/${modal.data.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ title: name }) });
        if (!res.ok) { alert("Failed to rename page."); return; }
        if (activePage?.id === modal.data.id) {
          setActivePage((p) => (p ? { ...p, title: name } : p));
        }
        await loadTree();
      }
      setModal(null);
    } catch {
      alert("Network error. Please try again.");
    }
  }

  async function deleteNode(kind: string, id: string) {
    const label = kind === "subject" ? "subject (and all its pages)" : "page";
    if (!confirm(`Delete this ${label}? Cannot be undone.`)) return;
    try {
      if (kind === "subject") {
        const res = await fetch(`/api/subjects/${id}`, { method: "DELETE" });
        if (!res.ok) { alert("Failed to delete subject."); return; }
        if (activePage?.subjectId === id) {
          if (saveTimer.current) clearTimeout(saveTimer.current);
          lastSavedContentRef.current = "";
          setActivePage(null);
          setContent("");
          setSaveState("idle");
        }
      } else if (kind === "page") {
        const res = await fetch(`/api/pages/${id}`, { method: "DELETE" });
        if (!res.ok) { alert("Failed to delete page."); return; }
        if (activePage?.id === id) {
          if (saveTimer.current) clearTimeout(saveTimer.current);
          lastSavedContentRef.current = "";
          setActivePage(null);
          setContent("");
          setSaveState("idle");
        }
      }
      await loadTree();
    } catch {
      alert("Network error while deleting.");
    }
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
    setTimeout(() => { ta.focus(); ta.selectionStart = ta.selectionEnd = s + text.length; }, 0);
  }
  function insertBlock(block: string) {
    const ta = textareaRef.current; if (!ta) return;
    const s = ta.selectionStart, e = ta.selectionEnd;
    const before = ta.value.slice(0, s);
    const after = ta.value.slice(e);
    const leading = before && !before.endsWith("\n") ? "\n\n" : before && !before.endsWith("\n\n") ? "\n" : "";
    const trailing = after && !after.startsWith("\n") ? "\n\n" : "";
    const snippet = leading + block + trailing;
    setContent(before + snippet + after);
    setTimeout(() => {
      ta.focus();
      ta.selectionStart = ta.selectionEnd = before.length + snippet.length;
    }, 0);
  }

  /* ─── Derived ─── */
  const currentPageObj = activePage
    ? subjects.flatMap((s) => s.topics).find((p) => p.id === activePage.id)
    : null;
  const isPublished = currentPageObj?.status === "published";

  const activeThemeValues = customTheme ?? DEFAULT_THEME;

  /* ── Reference picker: full page tree filtered by search ── */
  const allPages = subjects.flatMap((subj) =>
    subj.topics.map((pg) => ({
      ...pg,
      subjectSlug: subj.slug,
      subjectName: subj.name,
    }))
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
          <div className="sub">Subjects → Topics</div>
        </div>

        {/* Tree */}
        <div className="sidebar-tree">
          {subjects.length === 0 && <div className="tree-empty">No subjects — add one below</div>}

          {subjects.map((subj) => (
            <div key={subj.id} className="tree-node">
              <div className="tree-row subject"
                onClick={() => setExpanded((p) => ({ ...p, [subj.id]: !p[subj.id] }))}>
                <span className="caret">{expanded[subj.id] ? "▾" : "▸"}</span>
                <span className="name">{subj.name}</span>
                <button className="tree-icon-btn" title="Add page"
                  onClick={(e) => { e.stopPropagation(); openModal("add-page", { subjectId: subj.id }); }}>+</button>
                <button className="tree-icon-btn" title="Rename"
                  onClick={(e) => { e.stopPropagation(); openModal("rename-subject", { id: subj.id, name: subj.name }); }}>✎</button>
                <button className="tree-icon-btn" title="Delete"
                  onClick={(e) => { e.stopPropagation(); deleteNode("subject", subj.id); }}>×</button>
              </div>

              {expanded[subj.id] && (
                <div className="tree-children">
                  {subj.topics.length === 0 && <div className="tree-empty">No pages</div>}
                  {subj.topics.map((page) => (
                    <div key={page.id} className="tree-node">
                      <div className={`tree-row ${activePage?.id === page.id ? "active" : ""}`}
                        onClick={() => selectPage(page.id, page.title, subj.id, subj)}>
                        <span className="caret" style={{ fontSize: "0.5rem", opacity: 0.7 }}>
                          {page.status === "published" ? "●" : "○"}
                        </span>
                        <span className="name">{page.title}</span>
                        <button className="tree-icon-btn" title="Rename"
                          onClick={(e) => { e.stopPropagation(); openModal("rename-page", { id: page.id, name: page.title }); }}>✎</button>
                        <button className="tree-icon-btn" title="Delete"
                          onClick={(e) => { e.stopPropagation(); deleteNode("page", page.id); }}>×</button>
                      </div>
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
          <button className="menu-btn" onClick={() => setSidebarOpen((v) => !v)} style={{
            display: "none", background: "none", border: "1px solid var(--line)",
            borderRadius: "6px", padding: "6px 10px", cursor: "pointer", fontSize: "1rem",
            color: "var(--ink)",
          }}>☰</button>

          <div className="crumb" style={{ gap: "6px" }}>
            {activePage ? (
              <>
                <span style={{ fontWeight: 600, color: "var(--ink)" }}>{activePage.title}</span>
                {activePage.slug && (
                  isPublished ? (
                    <Link
                      href={`/${activePage.subjectSlug}/${activePage.slug}`}
                      target="_blank"
                      style={{ fontSize: "0.74rem", color: "var(--gold)", textDecoration: "none", opacity: 0.9 }}
                      title="Open published page"
                    >
                      /{activePage.subjectSlug}/{activePage.slug}
                    </Link>
                  ) : (
                    <span style={{ fontSize: "0.74rem", opacity: 0.65 }}>
                      /{activePage.subjectSlug}/{activePage.slug}
                    </span>
                  )
                )}
              </>
            ) : "No page selected"}
          </div>

          <span className="badge badge-admin">Admin</span>

          {activePage && (
            <>
              <span className={`save-pill ${saveState === "saving" ? "saving" : saveState === "error" ? "error" : "saved"}`}>
                {saveState === "saving" ? "saving..." : saveState === "error" ? "save failed" : "saved"}
              </span>

              <button className="tbtn" title="Theme colors"
                onClick={() => setShowSettings((v) => !v)} style={{ fontSize: "0.82rem" }}>Theme</button>

              <ThemeToggle />

              {isPublished
                ? <button className="tbtn" onClick={unpublishPage} style={{ color: "var(--ink-soft)" }}>Unpublish</button>
                : <button className="tbtn" onClick={publishPage} disabled={publishing}
                    style={{ background: "var(--gold)", color: "#fff", border: "1px solid var(--gold)", opacity: publishing ? 0.7 : 1 }}>
                    {publishing ? "Publishing..." : "Publish"}
                  </button>
              }

              <button className="tbtn" onClick={openHistory} title="Revision history">History</button>
            </>
          )}
        </div>

        {/* Settings / theme panel */}
        {activePage && showSettings && (
          <div className="settings-panel fade-in">
            <div className="settings-row">
              <label>Page background</label>
              <input type="color" value={activeThemeValues.paper}
                onChange={(e) => setCustomTheme({ ...activeThemeValues, paper: e.target.value })} />
            </div>
            <div className="settings-row">
              <label>Sidebar / ink</label>
              <input type="color" value={activeThemeValues.ink}
                onChange={(e) => setCustomTheme({ ...activeThemeValues, ink: e.target.value })} />
            </div>
            <div className="settings-row">
              <label>Accent color</label>
              <input type="color" value={activeThemeValues.gold}
                onChange={(e) => setCustomTheme({ ...activeThemeValues, gold: e.target.value })} />
            </div>
            <button className="tbtn" onClick={() => setCustomTheme(null)}>Reset to default</button>

            <div className="settings-row" style={{ flex: "1 1 100%", borderTop: "1px solid var(--line)", paddingTop: "10px", marginTop: "4px" }}>
              <label style={{ fontWeight: 600 }}>Page Tags:</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
                {tags.map((t, i) => (
                  <span key={`${t}-${i}`} className="badge" style={{ background: "var(--gold-soft)", color: "var(--gold)", border: "1px solid rgba(169,130,47,0.3)", padding: "3px 8px" }}>
                    #{t}
                    <button onClick={() => updateTags(tags.filter((_, idx) => idx !== i))} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", marginLeft: "6px", padding: 0 }}>×</button>
                  </span>
                ))}
                <input
                  type="text"
                  placeholder="+ Add tag (Enter)"
                  className="tbtn"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  style={{ width: "140px", padding: "4px 8px" }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const val = tagInput.trim().toLowerCase().replace(/^#+/, "");
                      if (val && !tags.includes(val)) {
                        updateTags([...tags, val]);
                      }
                      setTagInput("");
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
            <button className="tbtn" onClick={() => insertBlock("$$\n\n$$")}>Block math</button>
            <button className="tbtn" onClick={() => wrapSel("[", "](https://)")}>Link</button>
            <button className="tbtn" onClick={() => setRefPicker(true)}>[[Ref]]</button>

            <button className="tbtn" onClick={() => setImageModal({ url: "", caption: "", width: "100%" })} style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <IconImage size={13} /> Image
            </button>
            <button className="tbtn" onClick={() => insertBlock("| Header | Header |\n|--------|--------|\n| Cell   | Cell   |")}>Table</button>
            <button className="tbtn" onClick={() => insertBlock("\\begin{itemize}\n  \\item \n\\end{itemize}")}>Itemize</button>
            <button className="tbtn" onClick={() => insertBlock("\\begin{enumerate}\n  \\item \n\\end{enumerate}")}>Enum</button>
            <button className="tbtn" onClick={() => insertBlock("\\begin{algorithm}\n\\caption{My Algorithm}\n1: Initialization\n2: \\textbf{for} each item \\textbf{do}\n3:   process\n4: \\textbf{end for}\n\\end{algorithm}")}>Algorithm</button>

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
                background: "var(--panel)", color: "var(--ink)",
                border: "1px solid var(--line)", borderRadius: "8px", padding: "14px 16px",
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
                <code>[[subject/topic|Label]]</code> - internal link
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
                    onChange={(e) => setContent(e.target.value)}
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
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 18px", fontSize: "1.05rem", fontWeight: 700 }}>
              {modal.type === "add-subject"    && "New Subject"}
              {modal.type === "add-page"       && "New Page"}
              {modal.type === "rename-subject" && "Rename Subject"}
              {modal.type === "rename-page"    && "Rename Page"}
            </h2>
            <input
              autoFocus
              className="modal-input"
              type="text"
              value={modalInput}
              onChange={(e) => setModalInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitModal()}
              placeholder={modal.type.includes("page") ? "Page title" : "Subject name"}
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
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 18px", fontSize: "1.05rem", fontWeight: 700 }}>Insert Image</h2>

            <label style={{ fontSize: "0.8rem", fontWeight: 500, display: "block", marginBottom: "5px" }}>Image URL</label>
            <input className="modal-input" type="text" value={imageModal.url}
              onChange={(e) => setImageModal({ ...imageModal, url: e.target.value })}
              placeholder="https://..." style={{ marginBottom: "14px" }} autoFocus />

            <label style={{ fontSize: "0.8rem", fontWeight: 500, display: "block", marginBottom: "5px" }}>Caption (optional)</label>
            <input className="modal-input" type="text" value={imageModal.caption}
              onChange={(e) => setImageModal({ ...imageModal, caption: e.target.value })}
              placeholder="Figure 1: Description" style={{ marginBottom: "14px" }} />

            <label style={{ fontSize: "0.8rem", fontWeight: 500, display: "block", marginBottom: "5px" }}>Width (e.g., 50%, 100%, 400px)</label>
            <input className="modal-input" type="text" value={imageModal.width}
              onChange={(e) => setImageModal({ ...imageModal, width: e.target.value })}
              placeholder="100%" style={{ marginBottom: "20px" }} />

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button className="tbtn" onClick={() => setImageModal(null)}>Cancel</button>
              <button className="tbtn" onClick={() => {
                const rawUrl = imageModal.url.trim();
                if (!rawUrl) return;
                const safeUrl = escapeHtml(rawUrl);
                const safeWidth = sanitizeImageWidth(imageModal.width);
                const safeCaption = escapeHtml(imageModal.caption.trim());
                let html = `<figure>\n  <img src="${safeUrl}" alt="${safeCaption}" style="width: ${safeWidth}; max-width: 100%;" />`;
                if (safeCaption) html += `\n  <figcaption>${safeCaption}</figcaption>`;
                html += `\n</figure>`;
                insertBlock(html);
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
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 12px", fontSize: "1.05rem", fontWeight: 700 }}>Add Reference</h2>
            <input
              autoFocus
              className="modal-input"
              type="text"
              value={refQuery}
              onChange={(e) => setRefQuery(e.target.value)}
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
                      insertAtCursor(`[[${p.subjectSlug}/${p.slug}|${p.title}]]`);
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
                      {p.subjectName} · /{p.subjectSlug}/{p.slug}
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
