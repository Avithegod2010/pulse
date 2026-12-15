import type { ReactNode } from 'react';

/** Dark, monospaced log block with line numbers and simple level highlighting. */
export function CodeBlock({ lines }: { lines: string[] }) {
  return (
    <div className="codeblock" role="group" aria-label="Log excerpt">
      {lines.map((line, i) => (
        <div className="codeblock-line" key={i}>
          <span className="codeblock-num" aria-hidden="true">
            {i + 1}
          </span>
          <span className="codeblock-text">{highlightLine(line)}</span>
        </div>
      ))}
    </div>
  );
}

function highlightLine(line: string): ReactNode {
  const parts = line.split(/(\bERROR\b|\bWARN\b|\bWARNING\b|\bINFO\b)/g);
  return parts.map((part, i) => {
    if (part === 'ERROR') return <span key={i} className="tok-error">{part}</span>;
    if (part === 'WARN' || part === 'WARNING') return <span key={i} className="tok-warn">{part}</span>;
    if (part === 'INFO') return <span key={i} className="tok-info">{part}</span>;
    const ts = part.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+Z)(.*)$/);
    if (ts) {
      return (
        <span key={i}>
          <span className="tok-ts">{ts[1]}</span>
          {ts[2]}
        </span>
      );
    }
    return <span key={i}>{part}</span>;
  });
}
