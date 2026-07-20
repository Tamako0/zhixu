"use client";

import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import type { PluggableList } from "unified";

interface MarkdownMessageProps {
  content: string;
  streaming?: boolean;
}

const REMARK_PLUGINS: PluggableList = [remarkGfm, remarkMath];
const REHYPE_PLUGINS: PluggableList = [[rehypeKatex, {
  strict: "ignore" as const,
  throwOnError: false,
  trust: false,
}]];

function safeLink(href: string | undefined): string | undefined {
  // AI 生成的链接只允许页内锚点、HTTPS 和邮件协议，拒绝脚本等危险协议。
  if (!href) return undefined;
  if (href.startsWith("#") || /^(https:|mailto:)/i.test(href)) return href;
  return undefined;
}

const MARKDOWN_COMPONENTS: Components = {
  a({ node: _node, href, children, ...props }) {
    const safeHref = safeLink(href);
    const opensExternally = /^https:\/\//i.test(safeHref ?? "");
    return (
      <a
        {...props}
        href={safeHref}
        rel={opensExternally ? "noopener noreferrer nofollow" : undefined}
        target={opensExternally ? "_blank" : undefined}
      >
        {children}
      </a>
    );
  },
  img({ node: _node, alt }) {
    return <span className="ai-markdown-image-placeholder">{alt ? `［图片：${alt}］` : "［图片］"}</span>;
  },
};

/**
 * Markdown 解析器会把未闭合公式当作普通文本；未闭合代码围栏则只在渲染副本中补齐，
 * 保证流式阶段仍可读，同时不修改真实的累计回答内容。
 */
function stabilizeStreamingMarkdown(content: string, streaming: boolean): string {
  if (!streaming) return content;

  let openFence: string | null = null;
  for (const line of content.split("\n")) {
    const match = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (!match) continue;
    const marker = match[1];
    if (!openFence) {
      openFence = marker;
    } else if (
      marker[0] === openFence[0]
      && marker.length >= openFence.length
      && line.slice(match[0].length).trim() === ""
    ) {
      openFence = null;
    }
  }

  return openFence ? `${content}\n${openFence}` : content;
}

export const MarkdownMessage = memo(function MarkdownMessage({ content, streaming = false }: MarkdownMessageProps) {
  const renderedContent = stabilizeStreamingMarkdown(content, streaming);

  return (
    <div className={`ai-markdown${streaming ? " is-streaming" : ""}`}>
      <ReactMarkdown
        components={MARKDOWN_COMPONENTS}
        rehypePlugins={REHYPE_PLUGINS}
        remarkPlugins={REMARK_PLUGINS}
        skipHtml
      >
        {renderedContent}
      </ReactMarkdown>
    </div>
  );
});
