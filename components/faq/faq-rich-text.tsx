import type { ReactNode } from "react";
import Link from "next/link";

const RICH_TEXT =
  /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s]+)/g;

const LINK_CLASS = "underline underline-offset-4 hover:text-foreground";

type FaqRichTextOptions = {
  /** Link labels that must stay on one line (Inès: EN “terms of purchase”). */
  nowrapLabels?: string[];
};

/** Markdown bold, italics, and links for FAQ intro/answers (no guide-shell import). */
export function renderFaqRichText(
  text: string,
  keyPrefix: string,
  options?: FaqRichTextOptions,
): ReactNode[] {
  const nowrap = new Set(options?.nowrapLabels ?? []);
  const nodes: ReactNode[] = [];
  const re = new RegExp(RICH_TEXT.source, "g");
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(
        <span key={`${keyPrefix}-t-${last}`}>
          {text.slice(last, match.index)}
        </span>,
      );
    }
    const bold = match[1];
    const italic = match[2];
    const label = match[3];
    const markdownHref = match[4];
    const bareUrl = match[5];
    if (bold) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${match.index}`}>{bold}</strong>,
      );
    } else if (italic) {
      nodes.push(<em key={`${keyPrefix}-i-${match.index}`}>{italic}</em>);
    } else if (label && markdownHref) {
      const mailto = /^mailto:/i.test(markdownHref);
      const external = /^https?:\/\//.test(markdownHref);
      const linkClass = nowrap.has(label)
        ? `${LINK_CLASS} whitespace-nowrap`
        : LINK_CLASS;
      if (mailto) {
        nodes.push(
          <a
            key={`${keyPrefix}-a-${match.index}`}
            href={markdownHref}
            className={linkClass}
          >
            {label}
          </a>,
        );
      } else if (external) {
        nodes.push(
          <a
            key={`${keyPrefix}-a-${match.index}`}
            href={markdownHref}
            target="_blank"
            rel="nofollow noopener noreferrer"
            className={linkClass}
          >
            {label}
          </a>,
        );
      } else {
        nodes.push(
          <Link
            key={`${keyPrefix}-a-${match.index}`}
            href={markdownHref}
            className={linkClass}
          >
            {label}
          </Link>,
        );
      }
    } else if (bareUrl) {
      nodes.push(
        <a
          key={`${keyPrefix}-a-${match.index}`}
          href={bareUrl}
          target="_blank"
          rel="nofollow noopener noreferrer"
          className={LINK_CLASS}
        >
          {bareUrl}
        </a>,
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    nodes.push(
      <span key={`${keyPrefix}-t-${last}`}>{text.slice(last)}</span>,
    );
  }
  if (nodes.length === 0) {
    nodes.push(<span key={`${keyPrefix}-t-0`}>{text}</span>);
  }
  return nodes;
}
