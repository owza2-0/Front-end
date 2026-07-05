import { useMemo, useRef, useState } from 'react';
import { Check, Copy, FileCode2 } from 'lucide-react';

type Token = { text: string; className: string };

const RULES: Array<[RegExp, string]> = [
  [/^(#.*|\/\/.*)/, 'text-syntax-comment italic'],
  [/^("""[\s\S]*?"""|"[^"]*"|'[^']*')/, 'text-syntax-string'],
  [
    /^\b(import|from|def|class|async|await|return|yield|for|in|if|else|elif|while|with|as|not|and|or|None|True|False|self|const|let|var|function|export|type|interface|new)\b/,
    'text-syntax-keyword',
  ],
  [/^\b(\d+(?:\.\d+)?)\b/, 'text-syntax-number'],
  [/^([a-zA-Z_][a-zA-Z0-9_]*)(?=\()/, 'text-syntax-function'],
  [/^(@[a-zA-Z_][a-zA-Z0-9_]*)/, 'text-syntax-function'],
  [/^([{}[\]().,:;=+\-*/<>!&|]+)/, 'text-syntax-punctuation'],
];

function tokenizeLine(line: string): Token[] {
  const tokens: Token[] = [];
  let rest = line;
  while (rest.length > 0) {
    let matched = false;
    for (const [re, className] of RULES) {
      const m = rest.match(re);
      if (m && m[0].length > 0) {
        tokens.push({ text: m[0], className });
        rest = rest.slice(m[0].length);
        matched = true;
        break;
      }
    }
    if (!matched) {
      const m = rest.match(/^[a-zA-Z_][a-zA-Z0-9_]*|^\s+|^./);
      tokens.push({ text: m ? m[0] : rest[0], className: 'text-foreground/90' });
      rest = rest.slice(m ? m[0].length : 1);
    }
  }
  return tokens;
}

export function CodeBlock({
  code,
  filename,
  lang,
  streaming = false,
}: {
  code: string;
  filename: string;
  lang: string;
  streaming?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const cacheRef = useRef<{ code: string; lines: Token[][] } | null>(null);

  const lines = useMemo(() => {
    const cached = cacheRef.current;
    if (cached && cached.code === code) return cached.lines;

    const newLines = code.split('\n');
    let tokenized: Token[][];

    if (cached) {
      const oldLines = cached.code.split('\n');
      // If the only change is in the last line (streaming), only re-tokenize that line
      if (newLines.length === oldLines.length) {
        const prefixMatch = oldLines.slice(0, -1).every((l, i) => l === newLines[i]);
        if (prefixMatch) {
          tokenized = [
            ...cached.lines.slice(0, -1),
            tokenizeLine(newLines[newLines.length - 1]),
          ];
          cacheRef.current = { code, lines: tokenized };
          return tokenized;
        }
      }
    }

    tokenized = newLines.map(tokenizeLine);
    cacheRef.current = { code, lines: tokenized };
    return tokenized;
  }, [code]);

  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="group/code relative my-3 overflow-hidden rounded-lg border border-border bg-elevated">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <FileCode2 className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span className="truncate font-mono text-xs text-muted-foreground">{filename}</span>
          <span className="hidden rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-accent-foreground sm:inline">
            {lang}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {streaming && (
            <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-primary">
              <span className="size-1.5 rounded-full bg-primary animate-pulse-dot" aria-hidden="true" />
              writing
            </span>
          )}
          <button
            type="button"
            onClick={copy}
            className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label={copied ? 'Copied' : 'Copy code'}
          >
            {copied ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
          </button>
        </div>
      </div>
      <div className="overflow-x-auto scrollbar-thin">
        <pre className="px-0 py-2 font-mono text-[13px] leading-relaxed">
          <code>
            {lines.map((tokens, i) => (
              <div key={i} className="flex px-3 hover:bg-primary/5">
                <span
                  className="w-8 shrink-0 select-none pr-3 text-right text-syntax-comment/70"
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                <span className="whitespace-pre">
                  {tokens.map((t, j) => (
                    <span key={j} className={t.className}>
                      {t.text}
                    </span>
                  ))}
                  {streaming && i === lines.length - 1 && <span className="caret" aria-hidden="true" />}
                </span>
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}
