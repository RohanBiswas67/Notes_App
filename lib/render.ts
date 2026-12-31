import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeKatex from "rehype-katex";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";

// Extend the default sanitize schema to allow KaTeX classes and our custom tags
const schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    span: [
      ...(defaultSchema.attributes?.span ?? []),
      "className",
      "style",
      "ariaHidden",
      "role",
    ],
    div: [
      ...(defaultSchema.attributes?.div ?? []),
      "className",
      "style",
    ],
    img: [
      ...(defaultSchema.attributes?.img ?? []),
      "src", "alt", "style", "width", "height",
    ],
    math: ["xmlns"],
    annotation: ["encoding"],
  },
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    "math", "mrow", "mi", "mo", "mn", "msup", "msub", "mfrac",
    "msubsup", "mover", "munder", "mspace", "mtable", "mtr", "mtd", "mtext",
    "annotation", "semantics", "svg", "path", "line", "rect", "circle", "ellipse", "use", "g",
    // Allow figures
    "figure", "figcaption",
    // Allow tables
    "table", "thead", "tbody", "tr", "th", "td",
  ],
};

function preprocessLatex(md: string) {
  let processed = md;

  // Global LaTeX text formatting conversion
  processed = processed.replace(/\\textbf{([^}]+)}/g, "**$1**");
  processed = processed.replace(/\\textit{([^}]+)}/g, "*$1*");
  processed = processed.replace(/\\texttt{([^}]+)}/g, "`$1`");

  // Replace itemize
  processed = processed.replace(/\\begin{itemize}([\s\S]*?)\\end{itemize}/g, (match, content) => {
    const lines = content.split("\n").map((l: string) => l.trim()).filter(Boolean);
    const formatted = lines.map((line: string) => line.startsWith("\\item") ? line.replace(/\\item\s*/, "- ") : line).join("\n");
    return "\n\n" + formatted + "\n\n";
  });

  // Replace enumerate
  processed = processed.replace(/\\begin{enumerate}([\s\S]*?)\\end{enumerate}/g, (match, content) => {
    let i = 1;
    const lines = content.split("\n").map((l: string) => l.trim()).filter(Boolean);
    const formatted = lines.map((line: string) => line.startsWith("\\item") ? line.replace(/\\item\s*/, () => `${i++}. `) : line).join("\n");
    return "\n\n" + formatted + "\n\n";
  });

  // Replace algorithm
  processed = processed.replace(/\\begin{algorithm}([\s\S]*?)\\end{algorithm}/g, (match, content) => {
    let caption = "";
    let cleanContent = content.replace(/\\caption{([\s\S]*?)}/, (m: string, c: string) => {
      caption = c;
      return "";
    }).trim();
    
    // Add 2 trailing spaces to lines (except block math lines) for Markdown line breaks
    const lines = cleanContent.split("\n").map((line: string) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("$$")) return line;
      return line + "  ";
    }).join("\n");

    let html = `\n\n<div class="algorithm-box">\n`;
    if (caption) {
      html += `<div class="algorithm-caption">Algorithm: ${caption}</div>\n`;
    }
    html += `\n<div class="algorithm-code">\n\n${lines}\n\n</div>\n\n</div>\n\n`;
    return html;
  });

  return processed;
}

export interface ParsedPageRef {
  targetPath: string;
  anchor: string | null;
  label: string | null;
}

const internalLinkRegex = /\[\[([^\]]+)\]\]/g;
const fenceRegex = /^( {0,3})(`{3}|~{3})([\s\S]*?)\2[ \t]*$/gm;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c] ?? c));
}

function escapeAttr(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c] ?? c));
}

function buildRefLink(inner: string): string {
  let target = inner.trim();
  let label: string | null = null;

  const pipe = target.indexOf("|");
  if (pipe !== -1) {
    label = target.slice(pipe + 1).trim() || null;
    target = target.slice(0, pipe).trim();
  }

  let anchor: string | null = null;
  const hash = target.indexOf("#");
  if (hash !== -1) {
    anchor = target.slice(hash + 1).trim() || null;
    target = target.slice(0, hash).trim();
  }

  target = target.toLowerCase();
  anchor = anchor ? anchor.toLowerCase() : null;

  const href = "/" + target + (anchor ? "#" + anchor : "");
  const text = label ?? target;
  return `<a href="${escapeAttr(href)}">${escapeHtml(text)}</a>`;
}

/** Extract `[[...]]` page references from markdown (deduped, normalized). */
export function extractPageReferences(md: string): ParsedPageRef[] {
  const refs: ParsedPageRef[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  internalLinkRegex.lastIndex = 0;
  while ((match = internalLinkRegex.exec(md)) !== null) {
    let inner = match[1].trim();
    let label: string | null = null;
    const pipe = inner.indexOf("|");
    if (pipe !== -1) {
      label = inner.slice(pipe + 1).trim() || null;
      inner = inner.slice(0, pipe).trim();
    }
    let anchor: string | null = null;
    const hash = inner.indexOf("#");
    if (hash !== -1) {
      anchor = inner.slice(hash + 1).trim() || null;
      inner = inner.slice(0, hash).trim();
    }
    const targetPath = inner.toLowerCase();
    anchor = anchor ? anchor.toLowerCase() : null;
    const key = targetPath + "|" + (anchor ?? "");
    if (seen.has(key)) continue;
    seen.add(key);
    refs.push({ targetPath, anchor, label });
  }
  return refs;
}

/**
 * Rewrite `[[...]]` references into internal `<a>` tags.
 * Skips fenced code blocks (``` / ~~~) and inline code spans so examples stay literal.
 */
function preprocessPageReferences(md: string): string {
  let result = "";
  let lastIndex = 0;
  const fenceIter = md.matchAll(fenceRegex);
  let fenceMatch = fenceIter.next();
  while (!fenceMatch.done) {
    const m = fenceMatch.value;
    result += md.slice(lastIndex, m.index);
    result += m[0];
    lastIndex = m.index + m[0].length;
    fenceMatch = fenceIter.next();
  }
  result += md.slice(lastIndex);

  return result.replace(
    /(`[^`]*`)|(\[\[([^\]]+)\]\])/g,
    (match, inlineCode, _fullRef, inner) => {
      if (inlineCode) return inlineCode;
      return buildRefLink(inner.trim());
    },
  );
}

export async function renderMarkdown(md: string): Promise<string> {
  let processed = preprocessLatex(md);
  processed = preprocessPageReferences(processed);
  
  const result = await unified()
    .use(remarkParse)
    .use(remarkMath)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true }) // Needed to parse HTML tags like <figure>
    .use(rehypeRaw as any)
    .use(rehypeKatex as any, { throwOnError: false, strict: false })
    .use(rehypeSanitize, schema as Parameters<typeof rehypeSanitize>[0])
    .use(rehypeStringify as any)
    .process(processed);

  return String(result);
}
