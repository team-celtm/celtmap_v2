import React, { useState } from 'react';
import katex from 'katex';

interface FormattedMessageProps {
  content: string;
  isUser?: boolean;
  className?: string;
}

/**
 * Sanitizes common LLM LaTeX imperfections:
 * - fixes missing subscripts: \maxa -> \max_{a}, \sum{s'} -> \sum_{s'}
 * - strips outer delimiters if already passed inside
 */
function sanitizeLatex(expr: string): string {
  let cleaned = (expr || '').trim();

  // Strip wrapping delimiters if redundant
  if (cleaned.startsWith('\\[') && cleaned.endsWith('\\]')) {
    cleaned = cleaned.slice(2, -2).trim();
  } else if (cleaned.startsWith('$$') && cleaned.endsWith('$$')) {
    cleaned = cleaned.slice(2, -2).trim();
  } else if (cleaned.startsWith('\\(') && cleaned.endsWith('\\)')) {
    cleaned = cleaned.slice(2, -2).trim();
  }

  // Common LLM typos: e.g. \maxa -> \max_{a}, \mina -> \min_{a}
  cleaned = cleaned.replace(/\\max([a-zA-Z])(?![a-zA-Z])/g, '\\max_{$1}');
  cleaned = cleaned.replace(/\\min([a-zA-Z])(?![a-zA-Z])/g, '\\min_{$1}');
  cleaned = cleaned.replace(/\\argmax([a-zA-Z])(?![a-zA-Z])/g, '\\operatorname{argmax}_{$1}');
  cleaned = cleaned.replace(/\\argmin([a-zA-Z])(?![a-zA-Z])/g, '\\operatorname{argmin}_{$1}');

  // Common subscript omissions: e.g. \sum{s'} -> \sum_{s'}, \sum{i=0} -> \sum_{i=0}
  cleaned = cleaned.replace(/\\sum\{([^}]+)\}/g, '\\sum_{$1}');
  cleaned = cleaned.replace(/\\prod\{([^}]+)\}/g, '\\prod_{$1}');

  return cleaned;
}

/**
 * Display (block-level) LaTeX formula renderer using KaTeX
 */
const MathBlock: React.FC<{ math: string; isUser?: boolean }> = ({ math, isUser = false }) => {
  const sanitized = sanitizeLatex(math);
  let html = '';
  try {
    html = katex.renderToString(sanitized, {
      displayMode: true,
      throwOnError: false,
    });
  } catch {
    html = `<span class="katex-error">${sanitized}</span>`;
  }

  return (
    <div
      className={`my-2 p-3 px-4 rounded-xl overflow-x-auto text-center border shadow-xs transition-colors ${
        isUser
          ? 'bg-white/10 border-white/20 text-white'
          : 'bg-purple-500/5 dark:bg-purple-900/10 border-purple-500/20 text-on-surface'
      }`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

/**
 * Inline LaTeX formula renderer using KaTeX
 */
const InlineMath: React.FC<{ math: string; isUser?: boolean }> = ({ math, isUser = false }) => {
  const sanitized = sanitizeLatex(math);
  let html = '';
  try {
    html = katex.renderToString(sanitized, {
      displayMode: false,
      throwOnError: false,
    });
  } catch {
    html = `<span class="katex-error">${sanitized}</span>`;
  }

  return (
    <span
      className={`inline-block px-0.5 align-baseline ${isUser ? 'text-white' : 'text-on-surface'}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

/**
 * Parses inline markdown:
 * - `code` -> inline code pill
 * - $math$ or $$math$$ -> inline math
 * - \(math\) -> inline math
 * - (LaTeX symbol) e.g. (\pi) -> (π)
 * - standalone LaTeX symbol e.g. \pi -> π
 * - **bold** or __bold__ -> strong
 * - *italic* or _italic_ -> em
 * - [text](url) -> link
 */
function parseInline(text: string, isUser: boolean): React.ReactNode[] {
  const regex =
    /(`[^`]+`)|(\$\$?[^$\n]+?\$\$?)|(\\\[[^\]\n]+?\\\])|(\\\([^\)]+?\\\))|(\[[^\]]+\]\([^)]+\))|(\([^\)]*?\\[a-zA-Z]+[^\)]*?\))|(\\(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|omicron|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|infty|partial|nabla|approx|ne|neq|le|leq|ge|geq|times|cdot|to|rightarrow|leftarrow|Leftarrow|Rightarrow)\b)|(\*\*[^*]+\*\*|__[^_]+__)|(\*[^*]+\*|_[^_]+_)/g;

  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      const plain = text.substring(lastIdx, match.index).replace(/\*\*/g, '');
      if (plain) parts.push(plain);
    }

    const m = match[0];

    // 1: Inline code `...`
    if (m.startsWith('`') && m.endsWith('`')) {
      const code = m.slice(1, -1);
      parts.push(
        <code
          key={`code-${match.index}`}
          className={`px-1.5 py-0.5 rounded font-mono text-[11px] font-semibold ${
            isUser
              ? 'bg-white/20 text-white'
              : 'bg-surface-container-high dark:bg-white/10 text-purple-600 dark:text-purple-300'
          }`}
        >
          {code}
        </code>
      );
    }
    // 2: Math: $...$ or $$...$$
    else if (m.startsWith('$') && m.endsWith('$')) {
      let math = m;
      if (math.startsWith('$$') && math.endsWith('$$') && math.length >= 4) {
        math = math.slice(2, -2);
      } else if (math.startsWith('$') && math.endsWith('$') && math.length >= 2) {
        math = math.slice(1, -1);
      }
      // Check if it's purely a currency number like "$5" or "$100.50"
      if (/^\s*\d+(\.\d+)?\s*$/.test(math)) {
        parts.push(m);
      } else {
        parts.push(
          <InlineMath key={`dollar-math-${match.index}`} math={math} isUser={isUser} />
        );
      }
    }
    // 3: Inline bracket math \[ ... \] on single line
    else if (m.startsWith('\\[') && m.endsWith('\\]')) {
      const math = m.slice(2, -2);
      parts.push(
        <InlineMath key={`bracket-math-${match.index}`} math={math} isUser={isUser} />
      );
    }
    // 4: Inline paren math \( ... \)
    else if (m.startsWith('\\(') && m.endsWith('\\)')) {
      const math = m.slice(2, -2);
      parts.push(
        <InlineMath key={`paren-math-${match.index}`} math={math} isUser={isUser} />
      );
    }
    // 5: Markdown link [text](url)
    else if (m.startsWith('[') && m.includes('](')) {
      const linkMatch = /\[([^\]]+)\]\(([^)]+)\)/.exec(m);
      if (linkMatch) {
        parts.push(
          <a
            key={`link-${match.index}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-semibold hover:opacity-80 transition-opacity"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        parts.push(m);
      }
    }
    // 6: Parenthesized LaTeX command, e.g. (\pi)
    else if (m.startsWith('(') && m.endsWith(')') && m.includes('\\')) {
      const inner = m.slice(1, -1);
      parts.push(
        <React.Fragment key={`paren-cmd-${match.index}`}>
          (
          <InlineMath math={inner} isUser={isUser} />
          )
        </React.Fragment>
      );
    }
    // 7: Standalone LaTeX Greek / math symbol, e.g. \pi or \alpha
    else if (m.startsWith('\\')) {
      parts.push(
        <InlineMath key={`symbol-${match.index}`} math={m} isUser={isUser} />
      );
    }
    // 8: Bold **...** or __...__
    else if ((m.startsWith('**') && m.endsWith('**')) || (m.startsWith('__') && m.endsWith('__'))) {
      const boldText = m.slice(2, -2);
      parts.push(
        <strong
          key={`bold-${match.index}`}
          className={`font-bold ${isUser ? 'text-white' : 'text-on-surface dark:text-white'}`}
        >
          {boldText}
        </strong>
      );
    }
    // 9: Italic *...* or _..._
    else if ((m.startsWith('*') && m.endsWith('*')) || (m.startsWith('_') && m.endsWith('_'))) {
      const italicText = m.slice(1, -1);
      parts.push(
        <em key={`italic-${match.index}`} className="italic opacity-90">
          {italicText}
        </em>
      );
    }

    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    const remaining = text.substring(lastIdx).replace(/\*\*/g, '');
    if (remaining) parts.push(remaining);
  }

  return parts;
}

export const FormattedMessage: React.FC<FormattedMessageProps> = ({
  content,
  isUser = false,
  className = '',
}) => {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const handleCopyCode = (code: string, idx: number) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code);
      setCopiedIndex(idx);
      setTimeout(() => setCopiedIndex(null), 2000);
    }
  };

  if (!content) return null;

  // Separate code blocks from regular content
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  const elements: React.ReactNode[] = [];
  let lastPos = 0;
  let blockMatch: RegExpExecArray | null;
  let blockIdx = 0;

  while ((blockMatch = codeBlockRegex.exec(content)) !== null) {
    if (blockMatch.index > lastPos) {
      const textSection = content.substring(lastPos, blockMatch.index);
      elements.push(
        <TextSection
          key={`text-section-${blockIdx}`}
          text={textSection}
          isUser={isUser}
        />
      );
    }

    const lang = blockMatch[1] || 'code';
    const code = blockMatch[2].replace(/\n$/, '');
    const currentBlockIdx = blockIdx;

    elements.push(
      <div
        key={`code-block-${currentBlockIdx}`}
        className="my-2.5 rounded-xl overflow-hidden border border-outline-variant/30 bg-[#0d1117] text-[#c9d1d9] font-mono text-xs shadow-md"
      >
        <div className="flex items-center justify-between px-3 py-1.5 bg-[#161b22] border-b border-[#30363d] text-[10px] text-slate-400">
          <span className="font-bold uppercase tracking-wider">{lang}</span>
          <button
            type="button"
            onClick={() => handleCopyCode(code, currentBlockIdx)}
            className="flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">
              {copiedIndex === currentBlockIdx ? 'check' : 'content_copy'}
            </span>
            <span>{copiedIndex === currentBlockIdx ? 'Copied!' : 'Copy'}</span>
          </button>
        </div>
        <pre className="p-3 overflow-x-auto text-[11px] leading-relaxed">
          <code>{code}</code>
        </pre>
      </div>
    );

    lastPos = codeBlockRegex.lastIndex;
    blockIdx++;
  }

  if (lastPos < content.length) {
    const textSection = content.substring(lastPos);
    elements.push(
      <TextSection
        key={`text-section-${blockIdx}`}
        text={textSection}
        isUser={isUser}
      />
    );
  }

  return (
    <div className={`space-y-2 text-xs leading-relaxed font-sans ${className}`}>
      {elements}
    </div>
  );
};

interface TextSectionProps {
  text: string;
  isUser: boolean;
}

interface ListItem {
  text: string;
  mathBlocks: string[];
}

const TextSection: React.FC<TextSectionProps> = ({ text, isUser }) => {
  const lines = text.split('\n');
  const renderedNodes: React.ReactNode[] = [];
  let currentList: { type: 'ul' | 'ol'; items: ListItem[] } | null = null;
  let nodeIdx = 0;

  const flushList = () => {
    if (!currentList) return;
    const { type, items } = currentList;
    if (type === 'ul') {
      renderedNodes.push(
        <ul key={`ul-${nodeIdx++}`} className="space-y-2 my-1.5 pl-1">
          {items.map((item, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span
                className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${
                  isUser ? 'bg-white/80' : 'bg-purple-600 dark:bg-purple-400'
                }`}
              />
              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="leading-relaxed">{parseInline(item.text, isUser)}</div>
                {item.mathBlocks.map((mb, mIdx) => (
                  <MathBlock key={`item-math-${mIdx}`} math={mb} isUser={isUser} />
                ))}
              </div>
            </li>
          ))}
        </ul>
      );
    } else {
      renderedNodes.push(
        <ol key={`ol-${nodeIdx++}`} className="space-y-2 my-1.5 pl-1">
          {items.map((item, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span
                className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 mt-0.5 ${
                  isUser
                    ? 'bg-white/20 text-white'
                    : 'bg-surface-container-high text-on-surface-variant'
                }`}
              >
                {i + 1}
              </span>
              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="leading-relaxed">{parseInline(item.text, isUser)}</div>
                {item.mathBlocks.map((mb, mIdx) => (
                  <MathBlock key={`item-math-${mIdx}`} math={mb} isUser={isUser} />
                ))}
              </div>
            </li>
          ))}
        </ol>
      );
    }
    currentList = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Empty line -> check if list should continue or flush
    if (!trimmed) {
      let nextNonEmpty = '';
      for (let k = i + 1; k < lines.length; k++) {
        if (lines[k].trim()) {
          nextNonEmpty = lines[k].trim();
          break;
        }
      }
      // If the next non-empty line is a display formula or another bullet, don't break the list
      if (
        currentList &&
        (nextNonEmpty.startsWith('\\[') ||
          nextNonEmpty.startsWith('$$') ||
          /^[*\-•–—+]\s+/.test(nextNonEmpty) ||
          /^\d+\.\s+/.test(nextNonEmpty))
      ) {
        continue;
      }
      flushList();
      continue;
    }

    // 1. Single-line display math: \[ ... \] or $$ ... $$
    if (
      (trimmed.startsWith('\\[') && trimmed.endsWith('\\]') && trimmed.length >= 4) ||
      (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length >= 4)
    ) {
      const mathInner = trimmed.slice(2, -2).trim();
      if (currentList && currentList.items.length > 0) {
        currentList.items[currentList.items.length - 1].mathBlocks.push(mathInner);
      } else {
        flushList();
        renderedNodes.push(
          <MathBlock key={`math-${nodeIdx++}`} math={mathInner} isUser={isUser} />
        );
      }
      continue;
    }

    // 2. Multi-line display math starting with \[ or $$
    if (
      trimmed === '\\[' ||
      trimmed === '$$' ||
      (trimmed.startsWith('\\[') && !trimmed.endsWith('\\]')) ||
      (trimmed.startsWith('$$') && !trimmed.slice(2).includes('$$'))
    ) {
      const isBracket = trimmed.startsWith('\\[');
      const mathLines: string[] = [];
      const firstLineContent = trimmed.slice(2).trim();
      if (firstLineContent) mathLines.push(firstLineContent);

      while (i + 1 < lines.length) {
        i++;
        const nextRaw = lines[i];
        const nextTrimmed = nextRaw.trim();
        if (isBracket) {
          if (nextTrimmed === '\\]') {
            break;
          } else if (nextTrimmed.endsWith('\\]')) {
            const rest = nextTrimmed.slice(0, -2).trim();
            if (rest) mathLines.push(rest);
            break;
          } else {
            mathLines.push(nextRaw);
          }
        } else {
          if (nextTrimmed === '$$') {
            break;
          } else if (nextTrimmed.endsWith('$$')) {
            const rest = nextTrimmed.slice(0, -2).trim();
            if (rest) mathLines.push(rest);
            break;
          } else {
            mathLines.push(nextRaw);
          }
        }
      }

      const fullMath = mathLines.join('\n').trim();
      if (fullMath) {
        if (currentList && currentList.items.length > 0) {
          currentList.items[currentList.items.length - 1].mathBlocks.push(fullMath);
        } else {
          flushList();
          renderedNodes.push(
            <MathBlock key={`math-${nodeIdx++}`} math={fullMath} isUser={isUser} />
          );
        }
      }
      continue;
    }

    // 3. Bullet list item (*, -, •, –, —, +)
    const bulletMatch = /^[*\-•–—+]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      if (!currentList || currentList.type !== 'ul') {
        flushList();
        currentList = { type: 'ul', items: [] };
      }
      currentList.items.push({ text: bulletMatch[1], mathBlocks: [] });
      continue;
    }

    // 4. Numbered list item (e.g. 1. text)
    const numberedMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (numberedMatch) {
      if (!currentList || currentList.type !== 'ol') {
        flushList();
        currentList = { type: 'ol', items: [] };
      }
      currentList.items.push({ text: numberedMatch[1], mathBlocks: [] });
      continue;
    }

    // If it was a list before, flush it
    flushList();

    // 5. Headers
    if (trimmed.startsWith('#### ')) {
      renderedNodes.push(
        <h5
          key={`h5-${nodeIdx++}`}
          className={`font-bold text-xs mt-2.5 mb-1 ${
            isUser ? 'text-white' : 'text-on-surface dark:text-white'
          }`}
        >
          {parseInline(trimmed.substring(5), isUser)}
        </h5>
      );
      continue;
    }

    if (trimmed.startsWith('### ')) {
      renderedNodes.push(
        <h4
          key={`h4-${nodeIdx++}`}
          className={`font-bold text-sm mt-3 mb-1.5 ${
            isUser ? 'text-white' : 'text-on-surface dark:text-white'
          }`}
        >
          {parseInline(trimmed.substring(4), isUser)}
        </h4>
      );
      continue;
    }

    if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
      const headingText = trimmed.replace(/^#+\s*/, '');
      renderedNodes.push(
        <h3
          key={`h3-${nodeIdx++}`}
          className={`font-headline font-bold text-base mt-3 mb-1.5 ${
            isUser ? 'text-white' : 'text-on-surface dark:text-white'
          }`}
        >
          {parseInline(headingText, isUser)}
        </h3>
      );
      continue;
    }

    // 6. Blockquote
    if (trimmed.startsWith('> ')) {
      renderedNodes.push(
        <blockquote
          key={`quote-${nodeIdx++}`}
          className={`border-l-2 pl-3 my-1.5 italic ${
            isUser ? 'border-white/40 text-white/90' : 'border-purple-500/50 text-on-surface-variant'
          }`}
        >
          {parseInline(trimmed.substring(2), isUser)}
        </blockquote>
      );
      continue;
    }

    // 7. Regular paragraph line
    renderedNodes.push(
      <div key={`p-${nodeIdx++}`} className="my-1 leading-relaxed">
        {parseInline(rawLine, isUser)}
      </div>
    );
  }

  flushList();

  return <>{renderedNodes}</>;
};

export default FormattedMessage;
