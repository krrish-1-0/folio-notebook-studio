import React, { useEffect, useMemo, useRef } from 'react';
import { ExternalLink } from 'lucide-react';
import { DrawingCanvas } from './DrawingCanvas';
import { DrawTool, Notebook, Page, PAPER_STYLES, Stroke } from '../types';
import { autoArrangeText } from '../utils/autoArrange';

const URL_SPLIT_REGEX =
  /((?:https?:\/\/|www\.)[^\s<>)"']+|(?<![@\w])(?:[a-z0-9-]+\.)+(?:com|in|org|net|io|app|dev|co|ai|me|xyz|gov|edu|info|gg|tv)(?:\/[^\s<>)"']*)?)/gi;
const URL_MATCH_TEST =
  /^(?:https?:\/\/|www\.)[^\s<>)"']+$|^(?:[a-z0-9-]+\.)+(?:com|in|org|net|io|app|dev|co|ai|me|xyz|gov|edu|info|gg|tv)(?:\/[^\s<>)"']*)?$/i;

interface Props {
  sideClass: 'left-page' | 'right-page' | 'solo-page';
  notebook: Notebook;
  page: Page;
  pageIndex: number;
  tool: DrawTool;
  readMode: boolean;
  inkColor: string;
  brushSize: number;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  onFocusPage: () => void;
  onUpdatePage: (patch: Partial<Page>) => void;
  onToggleBookmark: () => void;
  onStrokesChange: (strokes: Stroke[]) => void;
}

export const BookPage: React.FC<Props> = ({
  sideClass,
  notebook,
  page,
  pageIndex,
  tool,
  readMode,
  inkColor,
  brushSize,
  canvasRef,
  onFocusPage,
  onUpdatePage,
  onToggleBookmark,
  onStrokesChange
}) => {
  const detectedLinks = useMemo(() => {
    const text = `${page.title || ''}\n${page.content || ''}`;
    const matches = text.match(URL_SPLIT_REGEX) || [];
    const seen = new Set<string>();
    return matches
      .map((raw) => raw.replace(/[.,;:!?]+$/, ''))
      .filter((u) => {
        const key = u.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((u) => ({
        label: u.replace(/^https?:\/\//i, ''),
        href: /^https?:\/\//i.test(u) ? u : `https://${u}`
      }));
  }, [page.title, page.content]);

  const wordCount = useMemo(() => {
    const t = (page.content || '').trim();
    return t ? t.split(/\s+/).length : 0;
  }, [page.content]);

  const paperStyleName = PAPER_STYLES.find((s) => s.id === notebook.paperStyle)?.name || 'Ruled';
  const hasTable = /^\s*[+|].*[+|]\s*$/m.test(page.content || '');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const minH = el.closest('.nb-scroll-wrap')?.clientHeight || 420;
    el.style.height = `${Math.max(el.scrollHeight, minH)}px`;
  }, [page.content, notebook.paperStyle, notebook.font, readMode]);

  return (
    <div className={`nb-page ${sideClass}`} onMouseDown={onFocusPage} onTouchStart={onFocusPage}>
      {/* Satin Ribbon Bookmark */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleBookmark();
        }}
        className={`ribbon-btn ${page.bookmarked ? 'bookmarked' : ''}`}
        title={page.bookmarked ? 'Remove bookmark' : 'Bookmark this page'}
        aria-label={page.bookmarked ? 'Remove bookmark' : 'Bookmark this page'}
      >
        <div className="ribbon-shape" />
      </button>

      {/* Editorial Page Header */}
      <div className="nb-page-header">
        <input
          className="nb-page-title"
          value={page.title}
          onChange={(e) => onUpdatePage({ title: e.target.value })}
          placeholder={`Page ${pageIndex + 1} title…`}
        />
        <input
          className="nb-page-date"
          value={page.date}
          onChange={(e) => onUpdatePage({ date: e.target.value })}
          placeholder="Date"
        />
      </div>

      {/* Scrollable Ruled / Grid / Dot / Blank Writing & Vector Drawing Surface */}
      <div className="nb-scroll-wrap">
        <div className="nb-paper-canvas">
          {readMode ? (
            <div
              className="nb-editor-text whitespace-pre-wrap break-words relative z-10"
              style={hasTable ? { fontFamily: "'JetBrains Mono', monospace", fontSize: '12.5px' } : undefined}
            >
              {(page.content || 'Nothing written yet. Switch to Edit to begin writing.').split(URL_SPLIT_REGEX).map((part, i) => {
                if (!URL_MATCH_TEST.test(part)) return <React.Fragment key={i}>{part}</React.Fragment>;
                const clean = part.replace(/[.,;:!?]+$/, '');
                const trail = part.slice(clean.length);
                const href = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
                return (
                  <React.Fragment key={i}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-current/50 hover:opacity-75 font-medium"
                      style={{ color: notebook.paperTint === 'midnight' ? '#e4956d' : '#9d441f' }}
                    >
                      {clean}
                    </a>
                    {trail}
                  </React.Fragment>
                );
              })}
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              value={page.content}
              onFocus={onFocusPage}
              onChange={(e) => onUpdatePage({ content: e.target.value })}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text/plain');
                if (!pasted) return;
                const result = autoArrangeText(pasted);
                if (result.kind === 'table' || result.kind === 'list') {
                  e.preventDefault();
                  const el = e.currentTarget;
                  const start = el.selectionStart;
                  const end = el.selectionEnd;
                  const before = page.content.slice(0, start);
                  const after = page.content.slice(end);
                  const next = `${before}${before && !before.endsWith('\n') ? '\n' : ''}${result.text}${
                    after && !after.startsWith('\n') ? '\n' : ''
                  }${after}`;
                  onUpdatePage({ content: next });
                }
              }}
              placeholder="Write freely, paste tables or lists to auto-arrange, or choose Pen above to sketch…"
              style={hasTable ? { fontFamily: "'JetBrains Mono', monospace", fontSize: '12.5px' } : undefined}
              className={`nb-editor-text overflow-hidden relative z-10 ${tool !== 'type' ? 'pointer-events-none select-none' : ''}`}
            />
          )}

          <DrawingCanvas
            strokes={page.strokes || []}
            tool={tool}
            color={inkColor}
            brushSize={brushSize}
            onInteract={onFocusPage}
            onChange={onStrokesChange}
            canvasRef={canvasRef}
          />
        </div>
      </div>

      {/* Discreet Inline Links Bar */}
      {detectedLinks.length > 0 && (
        <div
          className="no-print flex items-center gap-1.5 px-5 py-1.5 border-t border-black/[0.06] overflow-x-auto relative z-10"
          style={{ background: 'var(--paper-bg)' }}
        >
          <span
            className="text-[10px] uppercase tracking-wider font-medium shrink-0"
            style={{ color: 'var(--paper-muted)' }}
          >
            Links
          </span>
          {detectedLinks.map((lnk) => (
            <a
              key={lnk.href}
              href={lnk.href}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition hover:opacity-85 max-w-[210px]"
              style={
                notebook.paperTint === 'midnight'
                  ? { color: '#e4956d', background: 'rgba(201,111,67,0.16)' }
                  : { color: '#8f3f1e', background: 'rgba(180,83,42,0.10)' }
              }
            >
              <span className="truncate">{lnk.label}</span>
              <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
            </a>
          ))}
        </div>
      )}

      {/* Calm Page Footer */}
      <div className="nb-page-footer">
        <span className="truncate max-w-[60%]">
          {sideClass === 'right-page'
            ? `${paperStyleName} · ${wordCount} ${wordCount === 1 ? 'word' : 'words'}`
            : `${notebook.name} · ${wordCount} ${wordCount === 1 ? 'word' : 'words'}`}
        </span>
        <span className="font-medium tabular-nums shrink-0">{pageIndex + 1}</span>
      </div>
    </div>
  );
};
