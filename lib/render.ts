import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeKatex from "rehype-katex";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import { normalizeRefPath, slugify } from "@/lib/slug";

const ALLOWED_DIV_CLASSES = new Set(["algorithm-box", "algorithm-caption", "algorithm-code"]);
const SAFE_IMG_STYLE_PROPS = new Set(["width", "max-width", "height"]);

// Strict sanitize schema applied BEFORE rehypeKatex so user HTML can never
// inject arbitrary inline styles, classes, or scripts, while KaTeX output
// remains untouched.
const schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    div: [
      ...(defaultSchema.attributes?.div ?? []),
      ["className", "algorithm-box", "algorithm-caption", "algorithm-code"],
    ],
    span: [
      ...(defaultSchema.attributes?.span ?? []),
      ["className", "math-inline", "math-display"],
    ],
    code: [
      ...(defaultSchema.attributes?.code ?? []),
      ["className", /^language-./, "math-inline", "math-display"],
    ],
    img: [
      ...(defaultSchema.attributes?.img ?? []),
      "src",
      "alt",
      "width",
      "height",
      "style",
    ],
  },
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    "figure",
    "figcaption",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
  ],
};

function sanitizeStyleValue(rawStyle: string): string | null {
  const safeParts: string[] = [];
  for (const decl of rawStyle.split(";")) {
    const colon = decl.indexOf(":");
    if (colon === -1) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const val = decl.slice(colon + 1).trim();
    if (!SAFE_IMG_STYLE_PROPS.has(prop)) continue;
    if (/^\d+(?:\.\d+)?(?:px|%|em|rem|vw|vh)$|^auto$/i.test(val)) {
      safeParts.push(`${prop}: ${val}`);
    }
  }
  return safeParts.length > 0 ? safeParts.join("; ") : null;
}

/** Hast plugin: restrict inline styles on `<img>` and classes on `<div>`. */
function rehypeRestrictAttributes() {
  const visit = (node: any) => {
    if (node?.type === "element" && node.properties) {
      if (node.tagName === "img" && typeof node.properties.style === "string") {
        const cleaned = sanitizeStyleValue(node.properties.style);
        if (cleaned) node.properties.style = cleaned;
        else delete node.properties.style;
      } else if (node.tagName !== "img" && "style" in node.properties) {
        delete node.properties.style;
      }

      if (node.tagName === "div" && Array.isArray(node.properties.className)) {
        const filtered = node.properties.className.filter(
          (c: unknown) => typeof c === "string" && ALLOWED_DIV_CLASSES.has(c)
        );
        if (filtered.length > 0) node.properties.className = filtered;
        else delete node.properties.className;
      }
    }
    if (Array.isArray(node?.children)) {
      for (const child of node.children) visit(child);
    }
  };
  return (tree: any) => {
    visit(tree);
  };
}

/** Replace segments matched by `protect` with unique placeholders, returning text + restore fn. */
function protectSegments(
  input: string,
  pattern: RegExp,
  store: string[],
  prefix: string
): string {
  return input.replace(pattern, (match) => {
    const idx = store.push(match) - 1;
    return `\u0000${prefix}_${idx}\u0000`;
  });
}

function restoreSegments(input: string, store: string[], prefix: string): string {
  const re = new RegExp(`\\u0000${prefix}_(\\d+)\\u0000`, "g");
  return input.replace(re, (_, idx) => store[Number(idx)] ?? "");
}

/**
 * Line-by-line CommonMark fenced code block protector.
 * Only treats a line starting with 0-3 spaces + 3+ backticks (info string without backticks)
 * or 3+ tildes as an opening fence. Avoids regex backtracking and mid-line false matches.
 */
function protectFencedCodeBlocks(input: string, store: string[], prefix: string): string {
  const lines = input.split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const open = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
    const isValidOpen =
      open !== null &&
      (open[2][0] === "~" || !open[3].includes("`"));

    if (!isValidOpen) {
      out.push(line);
      i++;
      continue;
    }

    const fenceChar = open[2][0];
    const fenceLen = open[2].length;
    const blockLines = [line];
    i++;

    while (i < lines.length) {
      const cur = lines[i];
      blockLines.push(cur);
      i++;
      const closeMatch = /^( {0,3})(`{3,}|~{3,})[ \t]*$/.exec(cur);
      if (
        closeMatch &&
        closeMatch[2][0] === fenceChar &&
        closeMatch[2].length >= fenceLen
      ) {
        break;
      }
    }

    const idx = store.push(blockLines.join("\n")) - 1;
    out.push(`\u0000${prefix}_${idx}\u0000`);
  }

  return out.join("\n");
}

// Match multi-backtick inline code spans
const INLINE_CODE_RE = /(`+)([\s\S]*?)\1/g;
// Match display math ($$...$$) and inline math ($...$, avoiding escaped \$ and currency like "$5 and $10")
const DISPLAY_MATH_RE = /\$\$[\s\S]+?\$\$/g;
const INLINE_MATH_RE = /(?<!\\)\$(?!\s)(?:\\.|[^$\\\n])+?(?<!\s)\$/g;

/** Replace `\cmd{...}` with balanced brace matching so nested braces work. */
function replaceBalancedCommand(input: string, cmd: string, wrap: (inner: string) => string): string {
  const needle = `\\${cmd}{`;
  let out = "";
  let i = 0;

  while (i < input.length) {
    const start = input.indexOf(needle, i);
    if (start === -1) {
      out += input.slice(i);
      break;
    }

    out += input.slice(i, start);
    let cursor = start + needle.length;
    let depth = 1;
    while (cursor < input.length && depth > 0) {
      const ch = input[cursor];
      if (ch === "\\") {
        cursor += 2;
        continue;
      }
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      cursor++;
    }

    if (depth === 0) {
      const inner = input.slice(start + needle.length, cursor - 1);
      const processedInner = replaceBalancedCommand(inner, cmd, wrap);
      out += wrap(processedInner);
      i = cursor;
    } else {
      // Unclosed brace — leave untouched
      out += needle;
      i = start + needle.length;
    }
  }

  return out;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c] ?? c));
}

function parseRefInner(inner: string): { targetPath: string; anchor: string | null; label: string | null } {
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
    const rawAnchor = target.slice(hash + 1).trim();
    anchor = rawAnchor ? slugify(rawAnchor) || null : null;
    target = target.slice(0, hash).trim();
  }

  const targetPath = normalizeRefPath(target);
  return { targetPath, anchor, label };
}

function buildRefLink(rawMatch: string, inner: string): string {
  const { targetPath, anchor, label } = parseRefInner(inner);
  if (!targetPath) return rawMatch;

  const href = "/" + targetPath + (anchor ? "#" + anchor : "");
  const text = label ?? targetPath;
  return `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
}

function preprocessLatexEnvironments(md: string): string {
  let processed = md;

  processed = processed.replace(/\\begin\{itemize\}([\s\S]*?)\\end\{itemize\}/g, (_match, content) => {
    const lines = content.split("\n").map((l: string) => l.trim()).filter(Boolean);
    const formatted = lines
      .map((line: string) => (line.startsWith("\\item") ? line.replace(/\\item\s*/, "- ") : line))
      .join("\n");
    return "\n\n" + formatted + "\n\n";
  });

  processed = processed.replace(/\\begin\{enumerate\}([\s\S]*?)\\end\{enumerate\}/g, (_match, content) => {
    let i = 1;
    const lines = content.split("\n").map((l: string) => l.trim()).filter(Boolean);
    const formatted = lines
      .map((line: string) => (line.startsWith("\\item") ? line.replace(/\\item\s*/, () => `${i++}. `) : line))
      .join("\n");
    return "\n\n" + formatted + "\n\n";
  });

  processed = processed.replace(/\\begin\{algorithm\}([\s\S]*?)\\end\{algorithm\}/g, (_match, content) => {
    let caption = "";
    const withoutCaption = replaceBalancedCommand(content, "caption", (c) => {
      if (!caption) caption = c.trim();
      return "";
    }).trim();

    const lines = withoutCaption
      .split("\n")
      .map((line: string) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("$$")) return line;
        return line + "  ";
      })
      .join("\n");

    let html = `\n\n<div class="algorithm-box">\n`;
    if (caption) {
      html += `<div class="algorithm-caption">Algorithm: ${escapeHtml(caption)}</div>\n`;
    }
    html += `\n<div class="algorithm-code">\n\n${lines}\n\n</div>\n\n</div>\n\n`;
    return html;
  });

  return processed;
}

function preprocessLatexText(md: string): string {
  let processed = md;
  processed = replaceBalancedCommand(processed, "textbf", (inner) => `**${inner}**`);
  processed = replaceBalancedCommand(processed, "textit", (inner) => `*${inner}*`);
  processed = replaceBalancedCommand(processed, "texttt", (inner) => `\`${inner}\``);
  return processed;
}

export interface ParsedPageRef {
  targetPath: string;
  anchor: string | null;
  label: string | null;
}

const INTERNAL_LINK_RE = /\[\[([^\]]+)\]\]/g;

/** Extract `[[...]]` page references from markdown (deduped, slug-normalized, ignoring code & math). */
export function extractPageReferences(md: string): ParsedPageRef[] {
  const codeStore: string[] = [];
  const mathStore: string[] = [];
  let stripped = protectFencedCodeBlocks(md, codeStore, "FCODE");
  stripped = protectSegments(stripped, INLINE_CODE_RE, codeStore, "ICODE");
  stripped = protectSegments(stripped, DISPLAY_MATH_RE, mathStore, "DMATH");
  stripped = protectSegments(stripped, INLINE_MATH_RE, mathStore, "IMATH");

  const refs: ParsedPageRef[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  INTERNAL_LINK_RE.lastIndex = 0;

  while ((match = INTERNAL_LINK_RE.exec(stripped)) !== null) {
    const { targetPath, anchor, label } = parseRefInner(match[1]);
    if (!targetPath) continue;
    const key = targetPath + "|" + (anchor ?? "");
    if (seen.has(key)) continue;
    seen.add(key);
    refs.push({ targetPath, anchor, label });
  }
  return refs;
}

export async function renderMarkdown(md: string): Promise<string> {
  const fencedStore: string[] = [];
  const inlineCodeStore: string[] = [];
  const displayMathStore: string[] = [];
  const inlineMathStore: string[] = [];

  // 1. Protect code blocks & inline code first so nothing inside them is modified
  let processed = protectFencedCodeBlocks(md, fencedStore, "FCODE");
  processed = protectSegments(processed, INLINE_CODE_RE, inlineCodeStore, "ICODE");

  // 2. Transform LaTeX block environments (itemize/enumerate/algorithm may contain math)
  processed = preprocessLatexEnvironments(processed);

  // 3. Protect math blocks before rewriting inline LaTeX commands and [[...]] refs
  processed = protectSegments(processed, DISPLAY_MATH_RE, displayMathStore, "DMATH");
  processed = protectSegments(processed, INLINE_MATH_RE, inlineMathStore, "IMATH");

  // 4. Rewrite inline LaTeX formatting and [[...]] page references
  processed = preprocessLatexText(processed);
  processed = processed.replace(INTERNAL_LINK_RE, (fullMatch, inner) => buildRefLink(fullMatch, inner));

  // 5. Restore protected segments (math first, then code)
  processed = restoreSegments(processed, inlineMathStore, "IMATH");
  processed = restoreSegments(processed, displayMathStore, "DMATH");
  processed = restoreSegments(processed, inlineCodeStore, "ICODE");
  processed = restoreSegments(processed, fencedStore, "FCODE");

  const result = await unified()
    .use(remarkParse)
    .use(remarkMath)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw as any)
    .use(rehypeSanitize, schema as Parameters<typeof rehypeSanitize>[0])
    .use(rehypeRestrictAttributes)
    .use(rehypeKatex as any, { throwOnError: false, strict: false })
    .use(rehypeStringify as any)
    .process(processed);

  return String(result);
}
