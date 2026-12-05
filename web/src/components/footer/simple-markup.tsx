import React from "react";

// Renders the small text format used for admin-editable content.
// No HTML is interpreted, so admin text can't inject markup or scripts.
//   > text   highlighted banner      ## text   heading
//   - text   list item               text      paragraph
//   **bold**, [link](https://...)

const INLINE_PATTERN = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  INLINE_PATTERN.lastIndex = 0;
  while ((match = INLINE_PATTERN.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const key = `${keyPrefix}-${index++}`;
    if (match[1] !== undefined) {
      nodes.push(<strong key={key}>{match[1]}</strong>);
    } else {
      nodes.push(
        <a key={key} href={match[3]} target="_blank" rel="noopener noreferrer">
          {match[2]}
        </a>,
      );
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function SimpleMarkup({
  text,
  highlightClassName = "installment-highlight",
}: {
  text: string;
  highlightClassName?: string;
}) {
  const blocks: React.ReactNode[] = [];
  let listItems: React.ReactNode[] = [];

  const flushList = () => {
    if (listItems.length) {
      blocks.push(<ul key={`ul-${blocks.length}`}>{listItems}</ul>);
      listItems = [];
    }
  };

  text.split(/\r?\n/).forEach((rawLine, lineIndex) => {
    const line = rawLine.trim();
    const key = `l-${lineIndex}`;

    if (!line) {
      flushList();
      return;
    }
    if (line.startsWith("- ")) {
      listItems.push(<li key={key}>{renderInline(line.slice(2), key)}</li>);
      return;
    }

    flushList();
    if (line.startsWith("## ")) {
      blocks.push(<h3 key={key}>{renderInline(line.slice(3), key)}</h3>);
    } else if (line.startsWith("> ")) {
      blocks.push(
        <div key={key} className={highlightClassName}>
          {renderInline(line.slice(2), key)}
        </div>,
      );
    } else {
      blocks.push(<p key={key}>{renderInline(line, key)}</p>);
    }
  });
  flushList();

  return <>{blocks}</>;
}
