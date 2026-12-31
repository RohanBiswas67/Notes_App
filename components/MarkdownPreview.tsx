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
    const timer = setTimeout(() => {
      renderMarkdown(markdown)
        .then((res) => {
          if (isCurrent) setHtml(res);
        })
        .catch((err) => {
          console.error("Preview render error:", err);
        });
    }, 120);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [markdown]);

  return (
    <div
      className={`prose ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
