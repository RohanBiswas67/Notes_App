"use client";

import { useEffect, useState } from "react";
import { renderMarkdown } from "@/lib/render";

interface Props {
  markdown: string;
  className?: string;
}

export default function MarkdownPreview({ markdown, className = "" }: Props) {
  const [html, setHtml] = useState<string>("");

  useEffect(() => {
    let isCurrent = true;
    renderMarkdown(markdown).then((res) => {
      if (isCurrent) setHtml(res);
    });
    return () => {
      isCurrent = false;
    };
  }, [markdown]);

  return (
    <div
      className={`prose ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
