import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ScanTextIcon } from './Icons';
import { encode, decode } from 'gpt-tokenizer';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from './ui/sheet';
import { Card, CardContent } from './ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './ui/empty';
import { CopyButton, SlidingNumber } from './ui/animate-ui';

interface TokenizerPanelProps {
  isOpen: boolean;
  onClose: () => void;
  text: string;
}

interface Token {
  text: string;
  id: number;
}

const tokenize = (text: string): Token[] => {
  if (!text) return [];
  try {
    const tokenIds = encode(text);
    return tokenIds.map((id) => ({
      id,
      text: decode([id]),
    }));
  } catch (e) {
    console.error('Error during tokenization:', e);
    return [{ id: -1, text: 'Failed to tokenize content.' }];
  }
};

const tokenColors = [
  'bg-red-500/20 text-red-800 dark:text-red-300',
  'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300',
  'bg-blue-500/20 text-blue-800 dark:text-blue-300',
  'bg-amber-500/20 text-amber-800 dark:text-amber-300',
  'bg-purple-500/20 text-purple-800 dark:text-purple-300',
  'bg-indigo-500/20 text-indigo-800 dark:text-indigo-300',
];

export const TokenizerPanel: React.FC<TokenizerPanelProps> = ({ isOpen, onClose, text }) => {
  const [activeTab, setActiveTab] = useState<'text' | 'id'>('text');
  const [hoveredTokenInfo, setHoveredTokenInfo] = useState<{
    id: number;
    top: number;
    left: number;
  } | null>(null);
  const tokenContainerRef = useRef<HTMLDivElement>(null);

  const tokens = useMemo(() => tokenize(text), [text]);
  const tokenIdsString = useMemo(() => `[${tokens.map((t) => t.id).join(', ')}]`, [tokens]);

  useEffect(() => {
    setHoveredTokenInfo(null);
  }, [activeTab, isOpen]);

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
            <ScanTextIcon className="w-4 h-4 text-primary" />
            Prompt Tokenizer
          </SheetTitle>
          <SheetDescription>
            Inspect how your prompt segments into subword tokens and numeric token IDs.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 scroll-pane">
          <div className="grid grid-cols-2 gap-3">
            <Card className="py-3 gap-0">
              <CardContent className="px-4 flex flex-col gap-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">Total Tokens</span>
                <SlidingNumber
                  value={tokens.length}
                  className="text-xl font-bold font-mono text-foreground"
                />
              </CardContent>
            </Card>
            <Card className="py-3 gap-0">
              <CardContent className="px-4 flex flex-col gap-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">Characters</span>
                <SlidingNumber
                  value={text.length}
                  className="text-xl font-bold font-mono text-foreground"
                />
              </CardContent>
            </Card>
          </div>

          {tokens.length === 0 ? (
            <Empty className="my-4">
              <EmptyHeader>
                <EmptyMedia>
                  <ScanTextIcon className="size-5" />
                </EmptyMedia>
                <EmptyTitle>No text to tokenize</EmptyTitle>
                <EmptyDescription>
                  Start typing in the prompt composer to inspect live token boundaries.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'text' | 'id')}>
              <TabsList className="w-full grid grid-cols-2">
                <TabsTrigger value="text">Visualizer</TabsTrigger>
                <TabsTrigger value="id">Token IDs</TabsTrigger>
              </TabsList>

              <TabsContent value="text" className="mt-3">
                <div
                  ref={tokenContainerRef}
                  className="relative p-4 bg-muted/35 rounded-xl border border-border/80 text-sm leading-relaxed whitespace-pre-wrap"
                >
                  {tokens.map((token, index) => (
                    <span
                      key={index}
                      className={`px-1 py-0.5 rounded-sm cursor-default ${
                        tokenColors[index % tokenColors.length]
                      }`}
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const containerRect = tokenContainerRef.current?.getBoundingClientRect();
                        if (containerRect) {
                          setHoveredTokenInfo({
                            id: token.id,
                            top: rect.bottom - containerRect.top,
                            left: rect.left - containerRect.left + rect.width / 2,
                          });
                        }
                      }}
                      onMouseLeave={() => setHoveredTokenInfo(null)}
                    >
                      {token.text}
                    </span>
                  ))}
                  {hoveredTokenInfo && (
                    <div
                      className="absolute z-10 bg-popover text-popover-foreground border border-border text-xs font-mono px-2 py-1 rounded-md shadow-lg pointer-events-none tabular-nums"
                      style={{
                        top: `${hoveredTokenInfo.top + 6}px`,
                        left: `${hoveredTokenInfo.left}px`,
                        transform: 'translateX(-50%)',
                      }}
                    >
                      ID: {hoveredTokenInfo.id}
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="id" className="mt-3">
                <div className="relative p-4 bg-muted/35 rounded-xl border border-border/80 text-xs leading-relaxed">
                  <div className="absolute top-2.5 right-2.5">
                    <CopyButton content={tokenIdsString} variant="outline" size="icon-xs" />
                  </div>
                  <code className="whitespace-pre-wrap break-all font-mono text-foreground pr-8 block">
                    {tokenIdsString}
                  </code>
                </div>
              </TabsContent>
            </Tabs>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};