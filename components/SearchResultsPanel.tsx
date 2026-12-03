import React from 'react';
import { LinkIcon, FileTextIcon, ArrowUpRight } from './Icons';
import { type ResponseVersion } from '../types';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from './ui/sheet';
import { Badge } from './ui/badge';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './ui/empty';

interface SearchResultsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  sources: ResponseVersion['sources'];
}

const getSafeHref = (rawUrl: string): string | null => {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
};

const getHostname = (url: string) => {
  try {
    if (url.startsWith('doc://')) return 'Attached Document';
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.split('/')[0] || url;
  }
};

export const SearchResultsPanel: React.FC<SearchResultsPanelProps> = ({
  isOpen,
  onClose,
  sources,
}) => {
  const validSources = (sources || []).filter((s) => s && s.url);

  return (
    <Sheet
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent side="right" className="sm:max-w-md p-0 gap-0">
        <SheetHeader className="pr-12">
          <SheetTitle className="flex items-center gap-2">
            <LinkIcon className="w-4 h-4 text-primary" />
            Grounded Sources
            {validSources.length > 0 && (
              <Badge variant="secondary" className="tabular-nums">
                {validSources.length}
              </Badge>
            )}
          </SheetTitle>
          <SheetDescription>
            Web citations and indexed documents referenced in this response.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 scroll-pane">
          {validSources.length === 0 ? (
            <Empty className="my-8">
              <EmptyHeader>
                <EmptyMedia>
                  <LinkIcon className="size-5" />
                </EmptyMedia>
                <EmptyTitle>No sources attached</EmptyTitle>
                <EmptyDescription>
                  Enable Web &amp; Docs grounding to inspect citations for generated responses.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            validSources.map((source, index) => {
              const hostname = getHostname(source.url);
              const isDoc = source.url.startsWith('doc://');
              const safeHref = isDoc ? null : getSafeHref(source.url);
              const faviconUrl =
                !isDoc && safeHref
                  ? `https://www.google.com/s2/favicons?sz=32&domain_url=${encodeURIComponent(hostname)}`
                  : null;

              const content = (
                <div className="flex items-start gap-3">
                  <div className="shrink-0 mt-0.5 size-6 flex items-center justify-center rounded-md bg-muted text-muted-foreground text-xs font-semibold tabular-nums">
                    {index + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm font-medium truncate ${
                        isDoc ? 'text-foreground' : 'text-foreground group-hover:text-primary'
                      }`}
                    >
                      {source.title || 'Untitled Source'}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1 text-xs text-muted-foreground">
                      {isDoc ? (
                        <FileTextIcon className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        faviconUrl && (
                          <img src={faviconUrl} alt="" className="w-3.5 h-3.5 rounded-sm shrink-0" />
                        )
                      )}
                      <span className="truncate">{hostname}</span>
                    </div>
                  </div>
                  {safeHref && (
                    <ArrowUpRight className="w-4 h-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  )}
                </div>
              );

              return safeHref ? (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  key={`${source.url}-${index}`}
                  className="group block p-3 rounded-xl bg-background/70 border border-border/80 transition-colors hover:bg-accent/50 hover:border-border"
                >
                  {content}
                </a>
              ) : (
                <div
                  key={`${source.url}-${index}`}
                  className="block p-3 rounded-xl bg-background/70 border border-border/80"
                >
                  {content}
                </div>
              );
            })
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};