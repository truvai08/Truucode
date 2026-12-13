import { useMemo, useRef } from 'react';
import { tokenizeCode, type TokenType } from '../utils/syntaxHighlight.ts';

interface CodeEditorProps {
  value: string;
  onChange: (val: string) => void;
  langSlug?: string;
  fontSize?: number;
  onRun?: () => void;
  onSubmit?: () => void;
  ariaLabel?: string;
}

const TOKEN_CLASSES: Record<TokenType, string> = {
  plain: 'text-neutral-800 dark:text-[#d4d4d4]',
  comment: 'text-[#008000] dark:text-[#6a9955] italic',
  string: 'text-[#a31515] dark:text-[#ce9178]',
  keyword: 'text-[#af00db] dark:text-[#c586c0] font-medium',
  type: 'text-[#267f99] dark:text-[#4ec9b0]',
  number: 'text-[#098658] dark:text-[#b5cea8]',
  function: 'text-[#795e26] dark:text-[#dcdcaa]',
  operator: 'text-neutral-600 dark:text-[#9cdcfe]',
};

export function CodeEditor({
  value,
  onChange,
  langSlug = 'javascript',
  fontSize = 13.5,
  onRun,
  onSubmit,
  ariaLabel = 'Code editor',
}: CodeEditorProps) {
  const gutterRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lineCount = useMemo(() => {
    const count = value.split('\n').length;
    return Math.max(18, count);
  }, [value]);

  const tokens = useMemo(() => tokenizeCode(value, langSlug), [value, langSlug]);

  const handleScroll = () => {
    if (!textareaRef.current) return;
    const { scrollTop, scrollLeft } = textareaRef.current;
    if (gutterRef.current) {
      gutterRef.current.scrollTop = scrollTop;
    }
    if (highlightRef.current) {
      highlightRef.current.scrollTop = scrollTop;
      highlightRef.current.scrollLeft = scrollLeft;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) {
        onSubmit?.();
      } else {
        onRun?.();
      }
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const indent = '    ';
      const updated = value.slice(0, start) + indent + value.slice(end);
      onChange(updated);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + indent.length;
      });
    }
  };

  return (
    <div className="relative flex flex-1 min-h-0 overflow-hidden bg-[#fafafa] dark:bg-[#1e1e1e] font-mono">
      <div
        ref={gutterRef}
        aria-hidden="true"
        style={{ fontSize: `${fontSize}px`, lineHeight: '1.6' }}
        className="w-12 py-3 pr-3 text-right select-none overflow-hidden text-neutral-400 dark:text-neutral-600 bg-neutral-100/70 dark:bg-[#1a1a1a] border-r border-neutral-200 dark:border-[#2e2e2e] tabular-nums shrink-0"
      >
        {Array.from({ length: lineCount }).map((_, idx) => (
          <div key={idx + 1}>{idx + 1}</div>
        ))}
      </div>

      <div className="relative flex-1 min-w-0 h-full overflow-hidden">
        <pre
          ref={highlightRef}
          aria-hidden="true"
          style={{ fontSize: `${fontSize}px`, lineHeight: '1.6', tabSize: 4 }}
          className="absolute inset-0 m-0 p-3 font-mono whitespace-pre overflow-hidden pointer-events-none select-none"
        >
          {tokens.map((tok, idx) => (
            <span key={idx} className={TOKEN_CLASSES[tok.type]}>
              {tok.value}
            </span>
          ))}
          {value.endsWith('\n') ? ' ' : ''}
        </pre>

        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label={ariaLabel}
          style={{ fontSize: `${fontSize}px`, lineHeight: '1.6', tabSize: 4 }}
          className="relative z-10 w-full h-full p-3 m-0 resize-none bg-transparent text-transparent caret-neutral-900 dark:caret-[#ffa116] selection:bg-sky-500/25 focus:outline-none overflow-auto whitespace-pre"
        />
      </div>
    </div>
  );
}
