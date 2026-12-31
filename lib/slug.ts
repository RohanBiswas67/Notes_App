/** Generates a URL-safe slug from a name string */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Ensures a slug is non-empty (falls back to provided default) */
export function slugifyOrFallback(name: string, fallback = "item"): string {
  return slugify(name) || fallback;
}

/** Ensures a slug is unique within a list of existing slugs */
export function uniqueSlug(base: string, existing: string[]): string {
  const safeBase = base || "item";
  if (!existing.includes(safeBase)) return safeBase;
  let i = 2;
  while (existing.includes(`${safeBase}-${i}`)) i++;
  return `${safeBase}-${i}`;
}

/** Normalizes a `subject/topic` wiki-link target path using slugify per segment */
export function normalizeRefPath(rawPath: string): string {
  return rawPath
    .split("/")
    .map((segment) => slugify(segment))
    .filter(Boolean)
    .join("/");
}
