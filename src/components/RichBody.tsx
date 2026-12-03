import { Fragment, type ReactNode } from 'react';

const ACCENT = '#0A44BD';

function isSafeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmed)) return true;
  return /^https?:\/\//i.test(trimmed);
}

function renderLinkNode(key: number, href: string, label: string, breakWord = false): ReactNode {
  const external = /^https?:\/\//i.test(href);
  return (
    <a
      key={key}
      href={href}
      target={external ? '_blank' : undefined}
      rel={external ? 'noreferrer' : undefined}
      style={{
        color: ACCENT,
        textDecoration: 'underline',
        textUnderlineOffset: '3px',
        ...(breakWord ? { wordBreak: 'break-word' } : {}),
      }}
    >
      {label}
    </a>
  );
}

/** Parse inline Markdown (**bold**, *italic*, `code`, [label](url)), {{link:url|label}}, {{email:addr|label}}, bare URLs, and email addresses into React nodes without HTML injection. */
function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\{\{link:([^|}]+?)(?:\|([^}]+))?\}\}|\{\{email:([^|}]+?)(?:\|([^}]+))?\}\}|\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|(https?:\/\/[^\s<]+)|([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    if (match[2] !== undefined) {
      const href = match[2].trim();
      const label = (match[3] ?? '').trim() || href;
      nodes.push(isSafeUrl(href) ? renderLinkNode(key++, href, label, label === href) : label);
    } else if (match[4] !== undefined) {
      const email = match[4].trim();
      const href = `mailto:${email}`;
      const label = (match[5] ?? '').trim() || email;
      nodes.push(isSafeUrl(href) ? renderLinkNode(key++, href, label, label === email) : label);
    } else if (match[6] !== undefined && match[7] !== undefined) {
      const label = match[6];
      const href = match[7].trim();
      nodes.push(isSafeUrl(href) ? renderLinkNode(key++, href, label) : label);
    } else if (match[8] !== undefined) {
      nodes.push(
        <strong key={key++} style={{ fontWeight: 700 }}>
          {match[8]}
        </strong>
      );
    } else if (match[9] !== undefined) {
      nodes.push(<em key={key++}>{match[9]}</em>);
    } else if (match[10] !== undefined) {
      nodes.push(
        <code
          key={key++}
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: '0.86em',
            background: '#F4F6FA',
            padding: '2px 5px',
          }}
        >
          {match[10]}
        </code>
      );
    } else if (match[11] !== undefined) {
      const rawUrl = match[11];
      const trailingMatch = rawUrl.match(/[.,;:!?)\]}]+$/);
      const trailing = trailingMatch ? trailingMatch[0] : '';
      const href = trailing ? rawUrl.slice(0, -trailing.length) : rawUrl;
      if (isSafeUrl(href)) {
        nodes.push(renderLinkNode(key++, href, href, true));
        if (trailing) nodes.push(trailing);
      } else {
        nodes.push(rawUrl);
      }
    } else if (match[12] !== undefined) {
      const email = match[12];
      nodes.push(renderLinkNode(key++, `mailto:${email}`, email, true));
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes.map((n, i) => <Fragment key={i}>{n}</Fragment>);
}

/** Preserve single line breaks within a paragraph as <br /> elements. */
function renderLines(text: string): ReactNode[] {
  const lines = text.split('\n');
  return lines.map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {renderInline(line)}
    </Fragment>
  ));
}

interface RichBodyProps {
  blocks: string[];
  dropCap?: boolean;
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function extractHeadings(blocks: string[]): { id: string; text: string }[] {
  return blocks
    .map((b) => b.trim())
    .filter((b) => b.startsWith('## '))
    .map((b) => {
      const text = b.slice(3).trim();
      return { id: slugifyHeading(text), text };
    })
    .filter((h) => Boolean(h.id));
}

export function RichBody({ blocks, dropCap = false }: RichBodyProps) {
  let usedDropCap = false;

  return (
    <>
      {blocks.map((rawBlock, idx) => {
        const block = rawBlock.trim();
        if (!block) return null;

        // Horizontal rule
        if (/^---+$/.test(block)) {
          return (
            <hr
              key={idx}
              style={{
                border: 'none',
                borderTop: '1px solid #E5E5E5',
                margin: '32px 0',
              }}
            />
          );
        }

        // Subheadings (## or ###)
        if (block.startsWith('### ')) {
          return (
            <h3 key={idx} className="rich-h3">
              {renderInline(block.slice(4).trim())}
            </h3>
          );
        }
        if (block.startsWith('## ')) {
          const headingText = block.slice(3).trim();
          return (
            <h2 key={idx} id={slugifyHeading(headingText)} className="rich-h2">
              {renderInline(headingText)}
            </h2>
          );
        }

        // Blockquote (> ...)
        const lines = block.split('\n');
        if (lines.every((l) => l.trim().startsWith('> '))) {
          const quoteText = lines.map((l) => l.trim().slice(2)).join(' ');
          return (
            <blockquote key={idx} className="rich-quote">
              {renderInline(quoteText)}
            </blockquote>
          );
        }

        // Unordered list (- ... or * ...)
        if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
          return (
            <ul key={idx} className="rich-list">
              {lines.map((l, liIdx) => (
                <li key={liIdx}>{renderInline(l.trim().replace(/^[-*]\s+/, ''))}</li>
              ))}
            </ul>
          );
        }

        // Ordered list (1. ...)
        if (lines.every((l) => /^\d+\.\s+/.test(l.trim()))) {
          return (
            <ol key={idx} className="rich-list">
              {lines.map((l, liIdx) => (
                <li key={liIdx}>{renderInline(l.trim().replace(/^\d+\.\s+/, ''))}</li>
              ))}
            </ol>
          );
        }

        // Plain paragraph (apply drop cap via CSS ::first-letter so screen readers don't split the first word)
        // Only paragraphs long enough to wrap past the initial cap get one, so a short
        // one-line opener never leaves the cap hanging into the next paragraph.
        const shouldDropCap =
          dropCap && !usedDropCap && idx === 0 && block.length >= 160 && /^[A-Za-z0-9]/.test(block);
        if (shouldDropCap) {
          usedDropCap = true;
          return (
            <p key={idx} className="article-lead-p">
              {renderLines(block)}
            </p>
          );
        }

        return <p key={idx}>{renderLines(block)}</p>;
      })}
    </>
  );
}
