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

export async function renderMarkdown(md: string): Promise<string> {
  const preprocessed = preprocessLatex(md);
  
  const result = await unified()
    .use(remarkParse)
    .use(remarkMath)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true }) // Needed to parse HTML tags like <figure>
    .use(rehypeRaw as any)
    .use(rehypeKatex as any, { throwOnError: false, strict: false })
    .use(rehypeSanitize, schema as Parameters<typeof rehypeSanitize>[0])
    .use(rehypeStringify as any)
    .process(preprocessed);

  return String(result);
}
