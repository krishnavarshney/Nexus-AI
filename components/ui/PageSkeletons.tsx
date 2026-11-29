import React from 'react';
import { Skeleton } from './Skeleton';

/**
 * Chat / Home skeleton:
 * - When `hasConversation` is false, mirrors the Nexus AI Homepage (centered greeting + 2x2 prompt cards + bottom composer).
 * - When `hasConversation` is true, mirrors an active chat thread (user prompt, model tab + prose/block output + bottom composer).
 */
export const ChatViewSkeleton: React.FC<{ hasConversation?: boolean }> = ({ hasConversation = false }) => (
  <div className="flex flex-col h-full w-full bg-background overflow-hidden" role="status" aria-label="Loading chat">
    <div className="flex-1 overflow-hidden">
      {hasConversation ? (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
          {/* User message skeleton */}
          <div className="flex items-start gap-3 sm:gap-4">
            <Skeleton variant="circular" className="w-8 h-8 shrink-0" />
            <div className="flex-1 space-y-2.5 pt-1">
              <Skeleton className="h-4 w-3/4 max-w-lg" />
              <Skeleton className="h-4 w-1/2 max-w-sm" />
            </div>
          </div>

          {/* Assistant message skeleton */}
          <div className="flex items-start gap-3 sm:gap-4">
            <Skeleton variant="circular" className="w-8 h-8 shrink-0" />
            <div className="flex-1 min-w-0 space-y-4">
              {/* Model tab underline bar */}
              <div className="flex items-center gap-3 pb-2.5 border-b border-border">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-24 opacity-60" />
              </div>

              {/* Prose lines */}
              <div className="space-y-2.5">
                <Skeleton className="h-5 w-60" />
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-11/12" />
                <Skeleton className="h-3.5 w-4/5" />
              </div>

              {/* Structured block / code card */}
              <div className="rounded-xl border border-border bg-card/50 p-4 space-y-2.5">
                <div className="flex items-center justify-between pb-2 border-b border-border/60">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-3 w-12" />
                </div>
                <Skeleton className="h-3 w-5/6" />
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-3 w-3/4" />
              </div>

              {/* Action bar */}
              <div className="flex items-center justify-between pt-2 border-t border-border/50">
                <div className="flex items-center gap-2">
                  <Skeleton variant="rounded" className="w-7 h-7" />
                  <Skeleton variant="rounded" className="w-7 h-7" />
                  <Skeleton variant="rounded" className="w-7 h-7" />
                  <Skeleton variant="rounded" className="w-7 h-7" />
                </div>
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="h-full max-w-3xl mx-auto px-4 sm:px-6 flex flex-col items-center justify-center py-8 space-y-8">
          {/* Greeting hero */}
          <div className="flex flex-col items-center text-center space-y-3 w-full">
            <Skeleton variant="circular" className="w-12 h-12" />
            <Skeleton className="h-8 w-64 sm:w-80" />
            <Skeleton className="h-4 w-72 sm:w-96" />
          </div>

          {/* 2x2 suggestion cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-border bg-card/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton variant="rounded" className="w-6 h-6" />
                </div>
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-2/3 opacity-75" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>

    {/* Bottom composer skeleton */}
    <div className="shrink-0 px-3 sm:px-6 pb-4 pt-2">
      <div className="max-w-4xl mx-auto rounded-2xl border border-border bg-card p-3 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <Skeleton variant="rounded" className="w-9 h-9 shrink-0" />
          <Skeleton className="h-5 flex-1 max-w-md" />
          <Skeleton variant="rounded" className="w-9 h-9 shrink-0" />
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-border/60">
          <div className="flex items-center gap-2">
            <Skeleton variant="rounded" className="h-7 w-20" />
            <Skeleton variant="rounded" className="h-7 w-24 hidden sm:block" />
            <Skeleton variant="rounded" className="h-7 w-20 hidden sm:block" />
          </div>
          <Skeleton className="h-4 w-16" />
        </div>
      </div>
    </div>
  </div>
);

/**
 * Document Canvas skeleton: mirrors CanvasView header, centered block document, and bottom AI bar.
 */
export const CanvasViewSkeleton: React.FC = () => (
  <div className="flex flex-col h-full w-full bg-background overflow-hidden" role="status" aria-label="Loading document canvas">
    {/* Top h-14 Document Canvas header */}
    <div className="flex items-center justify-between gap-3 px-4 sm:px-6 h-14 border-b border-border shrink-0">
      <div className="flex items-center gap-3">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3 w-28 hidden sm:block" />
      </div>
      <div className="flex items-center gap-1.5">
        <Skeleton variant="rounded" className="h-9 w-9 sm:w-24" />
        <Skeleton variant="rounded" className="h-9 w-9 sm:w-20" />
        <Skeleton variant="rounded" className="h-9 w-9 sm:w-24" />
      </div>
    </div>

    {/* Centered document blocks */}
    <div className="flex-1 overflow-hidden">
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Heading 1 block */}
        <Skeleton className="h-8 w-2/3" />

        {/* Paragraph block */}
        <div className="space-y-2.5">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-4/5" />
        </div>

        {/* Checklist / task blocks */}
        <div className="space-y-2.5 pt-2">
          <Skeleton className="h-5 w-44" />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton variant="rounded" className="w-4 h-4 shrink-0" />
              <Skeleton className="h-3.5 w-3/5" />
            </div>
          ))}
        </div>

        {/* Code block */}
        <div className="rounded-xl border border-border bg-card/50 p-4 space-y-2.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-5/6" />
          <Skeleton className="h-3 w-2/3" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      </div>
    </div>

    {/* Bottom Canvas AI input bar */}
    <div className="shrink-0 border-t border-border px-4 sm:px-6 py-3 bg-background">
      <div className="max-w-3xl mx-auto flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
        <Skeleton className="h-4 flex-1" />
        <Skeleton variant="rounded" className="h-8 w-24 shrink-0" />
      </div>
    </div>
  </div>
);

/**
 * Conversation Graph skeleton: mirrors GraphView toolbar + dotted interactive flow canvas with node tree & zoom dock.
 */
export const GraphViewSkeleton: React.FC = () => (
  <div className="flex flex-col h-full w-full bg-background overflow-hidden" role="status" aria-label="Loading conversation graph">
    {/* Top Graph Toolbar */}
    <div className="px-3 sm:px-5 py-2.5 border-b border-border flex flex-wrap items-center justify-between gap-2 shrink-0">
      <div className="flex items-center gap-2.5">
        <Skeleton variant="rounded" className="w-5 h-5" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-28 hidden md:block" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton variant="rounded" className="h-8 w-36" />
        <Skeleton variant="rounded" className="h-8 w-28" />
      </div>
    </div>

    {/* Dotted interactive canvas */}
    <div
      className="flex-1 relative overflow-hidden bg-muted/20 flex flex-col items-center justify-center p-6"
      style={{
        backgroundImage: 'radial-gradient(hsl(var(--border)) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      <div className="flex flex-col items-center gap-6">
        {/* Root node card */}
        <div className="w-64 rounded-xl border border-border bg-card p-3.5 space-y-2 shadow-xs">
          <div className="flex items-center gap-2">
            <Skeleton variant="rounded" className="w-6 h-6" />
            <Skeleton className="h-3.5 w-32" />
          </div>
          <Skeleton className="h-3 w-44" />
        </div>

        {/* Vertical connector */}
        <div className="w-px h-7 bg-border" />

        {/* Child row: Turn + side Context node */}
        <div className="flex items-start gap-6 sm:gap-10">
          <div className="w-56 sm:w-60 rounded-xl border border-border bg-card p-3.5 space-y-2 shadow-xs">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-10" />
            </div>
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
          <div className="hidden sm:block w-52 rounded-xl border border-dashed border-border bg-card/80 p-3.5 space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-36" />
          </div>
        </div>

        {/* Vertical connector */}
        <div className="w-px h-7 bg-border" />

        {/* Model response node */}
        <div className="w-60 sm:w-64 rounded-xl border border-border bg-card p-3.5 space-y-2 shadow-xs">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3 w-12" />
          </div>
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
        </div>
      </div>

      {/* Bottom-left zoom controls skeleton */}
      <div className="absolute bottom-4 left-4 flex items-center gap-1 rounded-xl border border-border bg-card/90 p-1">
        <Skeleton variant="rounded" className="w-8 h-8" />
        <Skeleton variant="rounded" className="w-8 h-8" />
        <Skeleton variant="rounded" className="w-8 h-8" />
      </div>
    </div>
  </div>
);

/**
 * Memory Panel skeleton: mirrors editorial header + 12-col split (Pinned Facts & Long-Term Summary left 7, Short-Term Context right 5).
 */
export const MemoryPanelSkeleton: React.FC = () => (
  <div className="h-full w-full overflow-hidden bg-background" role="status" aria-label="Loading memory panel">
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header + search */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="space-y-2">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-72 sm:w-96" />
        </div>
        <Skeleton variant="rounded" className="h-10 w-full sm:w-64" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols */}
        <div className="lg:col-span-7 space-y-6">
          {/* Pinned Facts section */}
          <div className="rounded-2xl border border-border bg-card/40 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between bg-card">
              <Skeleton className="h-4 w-32" />
              <Skeleton variant="rounded" className="h-8 w-24" />
            </div>
            <div className="p-4 sm:p-5 space-y-3">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="p-3.5 rounded-xl border border-border bg-card space-y-2.5">
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-3/4" />
                  <div className="flex items-center justify-between pt-2 border-t border-border/60">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-6 w-14" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Long-Term Summary section */}
          <div className="rounded-2xl border border-border bg-card/40 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between bg-card">
              <Skeleton className="h-4 w-40" />
              <Skeleton variant="rounded" className="h-8 w-28" />
            </div>
            <div className="p-4 sm:p-5 space-y-3">
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3.5 w-11/12" />
              <Skeleton className="h-3.5 w-4/5" />
              <div className="flex flex-wrap gap-2 pt-3 border-t border-border/70">
                <Skeleton variant="rounded" className="h-6 w-20" />
                <Skeleton variant="rounded" className="h-6 w-24" />
                <Skeleton variant="rounded" className="h-6 w-16" />
              </div>
            </div>
          </div>
        </div>

        {/* Right 5 cols: Short-Term Context */}
        <div className="lg:col-span-5 rounded-2xl border border-border bg-card/40 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between bg-card">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-20" />
          </div>
          <div className="divide-y divide-border/70">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-4 flex items-start gap-3">
                <Skeleton variant="rounded" className="w-7 h-7 shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-2.5 w-16" />
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-4/5" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
);

/**
 * Documents / Knowledge Base skeleton: mirrors RAGPanel header, upload dropzone, search row, and 4-col document card grid.
 */
export const RAGPanelSkeleton: React.FC = () => (
  <div className="h-full w-full overflow-hidden bg-background" role="status" aria-label="Loading knowledge base">
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="space-y-2">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-72 sm:w-96" />
        </div>
        <Skeleton className="h-4 w-32" />
      </div>

      {/* Upload Dropzone */}
      <div className="w-full rounded-2xl border-2 border-dashed border-border bg-card/40 p-7 sm:p-9 flex flex-col items-center justify-center space-y-3">
        <Skeleton variant="rounded" className="w-11 h-11" />
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-3 w-72" />
      </div>

      {/* Collection header & search */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Skeleton variant="rounded" className="w-8 h-8" />
            <Skeleton className="h-5 w-40" />
          </div>
          <Skeleton variant="rounded" className="h-10 w-full sm:w-64" />
        </div>

        {/* 4-column document cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between">
                <Skeleton variant="rounded" className="w-10 h-10" />
                <div className="flex items-center gap-1.5">
                  <Skeleton variant="rounded" className="w-7 h-7" />
                  <Skeleton variant="rounded" className="w-7 h-7" />
                </div>
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-32" />
              </div>
              <div className="flex items-center justify-between pt-2.5 border-t border-border/70">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-14" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

/**
 * Automations / Workflows skeleton: mirrors AutomationView header + 3-col trigger/step pipeline cards.
 */
export const AutomationViewSkeleton: React.FC = () => (
  <div className="h-full w-full overflow-hidden bg-background" role="status" aria-label="Loading automations">
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="space-y-2">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-4 w-72 sm:w-96" />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="h-4 w-16" />
          <Skeleton variant="rounded" className="h-10 w-40" />
        </div>
      </div>

      {/* 3-column workflow cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="bg-card border border-border rounded-2xl overflow-hidden flex flex-col justify-between">
            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-12" />
              </div>
              {/* Trigger bar */}
              <div className="flex items-center gap-2 px-2.5 py-2.5 rounded-lg bg-background border border-border">
                <Skeleton variant="rounded" className="w-4 h-4 shrink-0" />
                <Skeleton className="h-3 w-36" />
              </div>
              {/* Action step pills */}
              <div className="flex items-center gap-2 pt-1">
                <Skeleton variant="rounded" className="h-7 w-28" />
                <Skeleton variant="rounded" className="h-7 w-28" />
              </div>
            </div>
            <div className="px-4 py-2.5 bg-muted/25 border-t border-border flex items-center justify-end gap-2">
              <Skeleton variant="rounded" className="h-7 w-14" />
              <Skeleton variant="rounded" className="h-7 w-16" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

/**
 * Tools & Reasoning Traces skeleton: mirrors ToolsPanel header + segmented tabs + split trace timeline/inspector workspace.
 */
export const ToolsPanelSkeleton: React.FC = () => (
  <div className="h-full w-full overflow-hidden bg-background" role="status" aria-label="Loading tools and reasoning traces">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header + Segmented Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-72 sm:w-[28rem]" />
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/40 p-1">
          <Skeleton variant="rounded" className="h-9 w-36" />
          <Skeleton variant="rounded" className="h-9 w-32" />
        </div>
      </div>

      {/* Trace toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton variant="rounded" className="h-10 w-64" />
        <div className="flex items-center gap-2">
          <Skeleton variant="rounded" className="h-8 w-24" />
          <Skeleton variant="rounded" className="h-8 w-24" />
        </div>
      </div>

      {/* Split trace timeline + detail inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-4 flex items-start gap-3">
              <Skeleton variant="circular" className="w-7 h-7 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-12" />
                </div>
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-4 w-20" />
          </div>
          <div className="space-y-2.5">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-5/6" />
            <Skeleton className="h-3.5 w-2/3" />
          </div>
          <div className="rounded-xl border border-border bg-background p-4 space-y-2">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        </div>
      </div>
    </div>
  </div>
);

/**
 * Prompt Studio / Tune skeleton: mirrors PromptEngineeringView 12-col split (System Instruction & Few-Shot left 7, Sandbox, Sliders & RAG right 5).
 */
export const PromptEngineeringViewSkeleton: React.FC = () => (
  <div className="h-full w-full overflow-hidden bg-background" role="status" aria-label="Loading prompt studio">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72 sm:w-96" />
        </div>
        <Skeleton variant="rounded" className="h-8 w-36" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols */}
        <div className="lg:col-span-7 space-y-6">
          {/* System Instruction Card */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-64" />
              </div>
              <Skeleton variant="rounded" className="h-8 w-24" />
            </div>
            <div className="p-5">
              <Skeleton variant="rounded" className="h-44 w-full" />
            </div>
          </div>

          {/* Few-Shot Examples Card */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-56" />
              </div>
              <Skeleton className="h-3 w-14" />
            </div>
            <div className="p-5 space-y-3">
              <div className="p-3.5 rounded-xl border border-border bg-background space-y-3">
                <Skeleton className="h-3 w-20" />
                <div className="flex items-start gap-2.5">
                  <Skeleton variant="rounded" className="w-6 h-6 shrink-0" />
                  <Skeleton variant="rounded" className="h-12 flex-1" />
                </div>
                <div className="flex items-start gap-2.5">
                  <Skeleton variant="rounded" className="w-6 h-6 shrink-0" />
                  <Skeleton variant="rounded" className="h-16 flex-1" />
                </div>
              </div>
              <Skeleton variant="rounded" className="h-10 w-full" />
            </div>
          </div>
        </div>

        {/* Right 5 cols */}
        <div className="lg:col-span-5 space-y-6">
          {/* Test Sandbox Card */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border space-y-1.5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-56" />
            </div>
            <div className="p-5 space-y-3">
              <Skeleton variant="rounded" className="h-20 w-full" />
              <div className="flex items-center justify-between">
                <Skeleton className="h-3 w-28" />
                <Skeleton variant="rounded" className="h-10 w-24" />
              </div>
            </div>
          </div>

          {/* Sampling Parameters Card */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border">
              <Skeleton className="h-4 w-40" />
            </div>
            <div className="p-5 space-y-5">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-3 w-10" />
                  </div>
                  <Skeleton className="h-2 w-full rounded-full" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

/**
 * Settings Panel skeleton: mirrors left settings tab rail + right settings cards.
 */
export const SettingsPanelSkeleton: React.FC = () => (
  <div className="h-full w-full overflow-hidden bg-background" role="status" aria-label="Loading settings">
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="pb-5 border-b border-border space-y-2">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-3 space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} variant="rounded" className="h-10 w-full" />
          ))}
        </div>
        <div className="md:col-span-9 space-y-5">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="px-6 py-4 border-b border-border space-y-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-64" />
              </div>
              <div className="p-6 space-y-4">
                <Skeleton variant="rounded" className="h-10 w-full" />
                <Skeleton variant="rounded" className="h-10 w-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);
