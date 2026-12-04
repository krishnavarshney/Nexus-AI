import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  FileUpIcon,
  FileTextIcon,
  CheckCircle2,
  XCircle,
  FileIcon,
  FileCodeIcon,
  FileImageIcon,
  RefreshCwIcon,
  SearchIcon,
  XIcon as ClearIcon,
  SpinnerIcon,
} from './Icons';
import { type RAGDocument } from '../types';
import { Tooltip } from './Sidebar';
import { AnimatedCounter, DeleteButton, FolderChip } from './ui/rare';

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

const formatRelativeTime = (timestamp?: number): string => {
  if (!timestamp) return '—';
  const now = Date.now();
  const seconds = Math.floor((now - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
};

const getFileIcon = (name: string, mimeType: string) => {
  const className = 'w-5 h-5 text-foreground/80';
  const extension = name.split('.').pop()?.toLowerCase() || '';
  if (mimeType.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp'].includes(extension)) {
    return <FileImageIcon className={className} />;
  }
  if (mimeType.includes('pdf') || extension === 'pdf') {
    return <FileTextIcon className={className} />;
  }
  if (['md', 'json', 'js', 'ts', 'tsx', 'py', 'html', 'css', 'sql', 'csv'].includes(extension)) {
    return <FileCodeIcon className={className} />;
  }
  return <FileIcon className={className} />;
};

const DocumentItem: React.FC<{
  doc: RAGDocument;
  onDelete: (id: string) => void;
  onReindex: (id: string) => void;
}> = ({ doc, onDelete, onReindex }) => {
  const isProcessing = doc.status === 'uploading' || doc.status === 'processing';

  const statusMeta = {
    uploading: {
      text: 'Uploading',
      cls: 'text-muted-foreground',
      icon: <SpinnerIcon className="w-3.5 h-3.5 animate-spin" />,
    },
    processing: {
      text: 'Indexing',
      cls: 'text-amber-600 dark:text-amber-400',
      icon: <SpinnerIcon className="w-3.5 h-3.5 animate-spin" />,
    },
    ready: {
      text: 'Indexed',
      cls: 'text-emerald-600 dark:text-emerald-400',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    error: {
      text: 'Error',
      cls: 'text-red-600 dark:text-red-400',
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
  }[doc.status];

  return (
    <div className="group bg-card border border-border rounded-xl p-4 transition-colors hover:border-foreground/30 flex flex-col justify-between gap-4">
      <div className="flex items-start justify-between gap-2">
        <div className="w-10 h-10 flex items-center justify-center bg-muted border border-border/80 rounded-lg flex-shrink-0">
          {getFileIcon(doc.name, doc.type)}
        </div>
        <div className="flex items-center gap-1">
          <Tooltip content="Re-index document">
            <button
              type="button"
              onClick={() => onReindex(doc.id)}
              aria-label="Re-index document"
              disabled={isProcessing}
              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 transition-colors"
            >
              <RefreshCwIcon className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
            </button>
          </Tooltip>
          <DeleteButton
            onConfirm={() => onDelete(doc.id)}
            variant="icon"
            size="sm"
            confirmLabel="Remove?"
            ariaLabel={`Delete ${doc.name}`}
          />
        </div>
      </div>

      <div className="min-w-0">
        <p className="font-medium text-foreground text-sm break-words line-clamp-2 leading-snug">
          {doc.name}
        </p>
        <div className="mt-1.5 flex items-center gap-2 text-xs font-mono text-muted-foreground tabular-nums">
          <span>{formatFileSize(doc.size)}</span>
          {doc.content && (
            <>
              <span className="opacity-40">·</span>
              <span>{doc.content.length.toLocaleString()} chars</span>
            </>
          )}
        </div>
      </div>

      <div className="space-y-2 pt-2.5 border-t border-border/70">
        {isProcessing && (
          <div className="w-full bg-muted rounded-full h-1 overflow-hidden">
            <div className="bg-foreground h-full w-1/2 rounded-full animate-pulse" />
          </div>
        )}
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className={`inline-flex items-center gap-1.5 font-medium ${statusMeta.cls}`}>
            {statusMeta.icon}
            <span>{statusMeta.text}</span>
          </span>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {formatRelativeTime(doc.uploadDate)}
          </span>
        </div>
        {doc.status === 'error' && doc.error && (
          <p className="text-[11px] leading-snug text-red-600 dark:text-red-400" data-testid="doc-error">
            {doc.error}
          </p>
        )}
      </div>
    </div>
  );
};

interface RAGPanelProps {
  documents: RAGDocument[];
  onUpload: (files: File[]) => void;
  onDelete: (id: string) => void;
  onReindex: (id: string) => void;
}

export const RAGPanel: React.FC<RAGPanelProps> = ({ documents, onUpload, onDelete, onReindex }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredDocuments = useMemo(() => {
    if (!searchQuery.trim()) return documents;
    return documents.filter((doc) => doc.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [documents, searchQuery]);

  const readyCount = useMemo(
    () => documents.filter((d) => d.status === 'ready').length,
    [documents]
  );

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      if (e.dataTransfer.files?.length) {
        onUpload(Array.from(e.dataTransfer.files));
        e.dataTransfer.clearData();
      }
    },
    [onUpload]
  );

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) onUpload(Array.from(e.target.files));
    e.target.value = '';
  };

  return (
    <div className="flex-1 min-h-0 h-full overflow-y-auto scroll-pane overscroll-contain bg-background pb-safe">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Editorial Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              Knowledge Base
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Upload documents to ground responses and inject context inside Chat and Prompt Studio.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono text-muted-foreground">
            <span>
              <AnimatedCounter value={readyCount} className="text-foreground font-semibold" /> ready
            </span>
            <span className="opacity-40">/</span>
            <span>
              <AnimatedCounter value={documents.length} className="text-foreground font-semibold" /> total
            </span>
          </div>
        </div>

        {/* Upload Dropzone */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`w-full rounded-2xl border-2 border-dashed p-6 sm:p-9 text-center cursor-pointer transition-all ${
            isDragging
              ? 'border-foreground bg-muted/60 scale-[1.005]'
              : 'border-border bg-card/40 hover:border-foreground/40 hover:bg-card'
          }`}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <input
            type="file"
            multiple
            ref={fileInputRef}
            onChange={handleFileSelect}
            className="hidden"
            accept=".pdf,.docx,.txt,.md,.markdown,.json,.csv,.xml,.yaml,.yml,.ts,.tsx,.js,.jsx,.py,.html,.css,.sql,.log,text/*,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          />
          <div className="flex flex-col items-center justify-center">
            <div className="w-11 h-11 rounded-xl bg-background border border-border flex items-center justify-center shadow-xs">
              <FileUpIcon className="h-5 w-5 text-foreground" />
            </div>
            <p className="mt-3.5 text-sm font-medium text-foreground">
              Drop files here or <span className="underline underline-offset-4">browse local files</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              PDF, DOCX, TXT, MD, JSON, CSV &amp; source code, up to 25 MB. The first 60k characters of each file are used.
            </p>
          </div>
        </div>

        {/* Documents Collection */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FolderChip isOpen={documents.length > 0} count={documents.length} size="md" />
              <h2 className="text-base font-semibold text-foreground">
                Indexed Collection
              </h2>
            </div>
            <div className="relative w-full sm:w-64">
              <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                placeholder="Search documents..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[40px] bg-card border border-border rounded-lg pl-9 pr-8 py-2 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                >
                  <ClearIcon className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {documents.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-14 px-6 border border-dashed border-border rounded-2xl bg-card/30">
              <FileIcon className="w-9 h-9 text-muted-foreground/70" />
              <h3 className="mt-3 text-sm font-semibold text-foreground">No documents indexed yet</h3>
              <p className="mt-1 text-xs text-muted-foreground max-w-sm">
                Upload notes, specs, or reference files above to make them selectable across Chat and Prompt Studio.
              </p>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-border rounded-2xl bg-card/30">
              <SearchIcon className="w-8 h-8 text-muted-foreground/70" />
              <h3 className="mt-3 text-sm font-semibold text-foreground">No matching documents</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                No files match &ldquo;{searchQuery}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-3 min-h-[34px] px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium text-foreground transition-colors"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pb-6">
              {filteredDocuments.map((doc) => (
                <DocumentItem key={doc.id} doc={doc} onDelete={onDelete} onReindex={onReindex} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
