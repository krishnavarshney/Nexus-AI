import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenText, FileText } from 'lucide-react';
import { Popover, PopoverAnchor, PopoverContent } from './ui/popover';
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from './ui/trace';
import type { PromptContext } from '../types';

/** A knowledge-base passage the model can cite as [citation]. */
export interface KnowledgePassage {
  citation: number;
  docName: string;
  page?: number;
  text: string;
}

export const passagesFromPromptContext = (ctx?: PromptContext): KnowledgePassage[] =>
  (ctx?.retrievedDocuments || [])
    .filter((d): d is typeof d & { citation: number } => typeof d.citation === 'number')
    .map((d) => ({ citation: d.citation, docName: d.name, page: d.page, text: d.content }));

/** Which passage numbers the answer actually cites. */
export const citedNumbers = (answer: string): Set<number> =>
  new Set(Array.from(answer.matchAll(/\[(\d+)\]/g), (m) => Number(m[1])));

const shortName = (name: string) => {
  const base = name.replace(/\.[a-z0-9]{1,5}$/i, '');
  return base.length > 18 ? `${base.slice(0, 17)}…` : base;
};

const excerpt = (text: string, max = 420) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max).replace(/\s+\S*$/, '')}…` : clean;
};

const location = (p: Pick<KnowledgePassage, 'docName' | 'page'>) => (p.page ? `${p.docName} · page ${p.page}` : p.docName);

/**
 * Inline [n] chip for a document passage. Hover, focus or tap shows the file, page and the
 * passage text, so the reader can check the claim without leaving the answer.
 */
export const DocCitation: React.FC<{ passage: KnowledgePassage; total?: number }> = ({ passage, total }) => {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const schedule = (next: boolean, delay: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), delay);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <button
          type="button"
          data-testid="doc-citation"
          aria-label={`Source ${passage.citation}: ${location(passage)}`}
          onMouseEnter={() => schedule(true, 180)}
          onMouseLeave={() => schedule(false, 120)}
          onFocus={(e) => e.target.matches(':focus-visible') && setOpen(true)}
          onBlur={() => schedule(false, 0)}
          onClick={() => setOpen((v) => !v)}
          className={`mx-0.5 inline-flex h-[19px] -translate-y-px items-center gap-1 rounded-full border border-border/70 bg-muted/80 pl-1 pr-1.5 align-baseline font-sans text-[11px] font-semibold leading-none text-muted-foreground transition-colors hover:border-border hover:bg-card hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring ${open ? 'border-border bg-card text-foreground shadow-sm' : ''}`}
        >
          <FileText className="size-3 shrink-0" aria-hidden="true" />
          <span className="max-w-[9rem] truncate">{shortName(passage.docName)}</span>
          {passage.page !== undefined && <span className="font-normal opacity-70">p.{passage.page}</span>}
          <span className="tabular-nums opacity-65">{passage.citation}</span>
        </button>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        align="center"
        sideOffset={6}
        className="w-80 p-3"
        onMouseEnter={() => schedule(true, 0)}
        onMouseLeave={() => schedule(false, 120)}
        onOpenAutoFocus={(e) => e.preventDefault()}
        data-testid="doc-citation-card"
      >
        <div className="flex items-center gap-2 text-xs font-medium text-foreground">
          <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate">{passage.docName}</span>
          {passage.page !== undefined && <span className="shrink-0 text-muted-foreground">Page {passage.page}</span>}
        </div>
        <blockquote className="mt-2 border-l-2 border-border pl-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
          {excerpt(passage.text)}
        </blockquote>
        <p className="mt-2 text-[11px] text-muted-foreground/80 tabular-nums">
          Passage {passage.citation}
          {total ? ` of ${total}` : ''}
        </p>
      </PopoverContent>
    </Popover>
  );
};

/**
 * "Answered from N passages in your files": a shadcn Trace line that expands into every
 * passage sent to the model, with the ones the answer cites listed first.
 */
export const KnowledgeSourcesTrace: React.FC<{ passages: KnowledgePassage[]; answer: string; isStreaming: boolean }> = ({
  passages,
  answer,
  isStreaming,
}) => {
  const cited = useMemo(() => citedNumbers(answer), [answer]);
  const files = useMemo(() => Array.from(new Set(passages.map((p) => p.docName))), [passages]);
  const ordered = useMemo(
    () => [...passages].sort((a, b) => Number(cited.has(b.citation)) - Number(cited.has(a.citation)) || a.citation - b.citation),
    [passages, cited]
  );
  if (passages.length === 0) return null;

  const citedCount = passages.filter((p) => cited.has(p.citation)).length;
  const fileLabel = files.length === 1 ? files[0] : `${files.length} files`;
  const title = isStreaming
    ? `Reading ${passages.length} passage${passages.length === 1 ? '' : 's'} from ${fileLabel}`
    : citedCount > 0
      ? `Cited ${citedCount} of ${passages.length} passage${passages.length === 1 ? '' : 's'} from ${fileLabel}`
      : `Checked ${passages.length} passage${passages.length === 1 ? '' : 's'} from ${fileLabel}, none cited`;

  return (
    <Trace className="mb-3.5" data-testid="knowledge-sources">
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine status={isStreaming ? 'running' : undefined}>
            <TraceIcon>
              <BookOpenText />
            </TraceIcon>
            <TraceTitle>{title}</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent className="space-y-3 pt-0.5">
          {ordered.map((p) => {
            const isCited = cited.has(p.citation);
            return (
              <div key={p.citation} className={isCited || isStreaming ? '' : 'opacity-60'} data-testid="knowledge-passage">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <span className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-muted px-1 font-semibold tabular-nums text-foreground">
                    {p.citation}
                  </span>
                  <span className="truncate font-medium text-foreground">{p.docName}</span>
                  {p.page !== undefined && <TraceDescription>page {p.page}</TraceDescription>}
                  {!isCited && !isStreaming && <TraceDescription>not cited</TraceDescription>}
                </div>
                <p className="mt-1 line-clamp-3 text-[12.5px] leading-relaxed">{excerpt(p.text, 300)}</p>
              </div>
            );
          })}
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  );
};
