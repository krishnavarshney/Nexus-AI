import React, { useState, useEffect, useMemo, useRef } from 'react';
import ReactDOM from 'react-dom';
import { type CanvasState, type CanvasBlock, type CanvasBlockType } from '../types';
import {
  DownloadIcon,
  PlusIcon,
  SparklesIcon as AiIcon,
  TextIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  CodeIcon,
  CheckSquareIcon,
  ArrowUpIcon,
  EditIcon,
  GripVertical,
  Wand2,
  BookText,
  Pilcrow,
  Shrink,
  CopyIcon,
  CheckIcon,
  TrashIcon,
} from './Icons';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Tooltip } from './Sidebar';
import { AnimatedCounter } from './ui/rare';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';

const simpleUuid = () => `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

type AiAction = 'improve' | 'summarize' | 'shorter' | 'continue';

function serializeBlocksToMarkdown(blocks: CanvasBlock[]): string {
  return blocks
    .map((block) => {
      const text = block.content || '';
      switch (block.type) {
        case 'heading1':
          return `# ${text}`;
        case 'heading2':
          return `## ${text}`;
        case 'heading3':
          return `### ${text}`;
        case 'code':
          return `\`\`\`${block.meta?.lang || ''}\n${text}\n\`\`\``;
        case 'task':
          return `- [${block.meta?.checked ? 'x' : ' '}] ${text}`;
        default:
          return text;
      }
    })
    .join('\n\n')
    .trim();
}

const BlockActionToolbar: React.FC<{
  element: HTMLElement;
  onAiAction: (action: AiAction | { custom: string }) => void;
  onEdit: () => void;
  onDelete: () => void;
  canDelete: boolean;
  onClose: () => void;
}> = ({ element, onAiAction, onEdit, onDelete, canDelete, onClose }) => {
  const [isCustomInput, setIsCustomInput] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !element.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, element]);

  useEffect(() => {
    if (isCustomInput) inputRef.current?.focus();
  }, [isCustomInput]);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (customPrompt.trim()) onAiAction({ custom: customPrompt });
  };

  const actionButtons: { action: AiAction; label: string; icon: React.ReactNode }[] = [
    { action: 'improve', label: 'Improve', icon: <Wand2 className="w-4 h-4" /> },
    { action: 'summarize', label: 'Summarize', icon: <BookText className="w-4 h-4" /> },
    { action: 'shorter', label: 'Make Shorter', icon: <Shrink className="w-4 h-4" /> },
    { action: 'continue', label: 'Continue', icon: <Pilcrow className="w-4 h-4" /> },
  ];

  const rect = element.getBoundingClientRect();
  const clampedTop = Math.max(12, Math.min(window.innerHeight - 64, rect.top - 56));
  const clampedLeft = Math.min(Math.max(rect.left + rect.width / 2, 160), window.innerWidth - 160);

  return ReactDOM.createPortal(
    <div
      ref={ref}
      className="fixed z-50 bg-card/95 backdrop-blur-md text-foreground border border-border shadow-xl rounded-xl p-1.5 flex items-center gap-1 animate-scale-up max-w-[calc(100vw-24px)] overflow-x-auto"
      style={{ top: clampedTop, left: clampedLeft, transform: 'translateX(-50%)' }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <Tooltip content="Edit block" side="bottom">
        <button
          type="button"
          onClick={onEdit}
          aria-label="Manual Edit"
          className="min-w-[34px] min-h-[34px] flex-shrink-0 bg-muted hover:bg-accent text-foreground rounded-lg flex items-center justify-center transition-colors"
        >
          <EditIcon className="w-4 h-4" />
        </button>
      </Tooltip>
      <div className="w-px h-5 bg-border mx-1 flex-shrink-0" />

      {isCustomInput ? (
        <form onSubmit={handleCustomSubmit} className="flex items-center gap-2">
          <AiIcon className="w-4 h-4 text-muted-foreground ml-1 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            onBlur={() => !customPrompt && setIsCustomInput(false)}
            className="bg-transparent focus:outline-none px-1.5 w-48 sm:w-56 text-sm text-foreground placeholder:text-muted-foreground"
            placeholder="Ask AI to edit this block..."
          />
          <button
            type="submit"
            aria-label="Submit custom edit"
            className="w-8 h-8 flex-shrink-0 bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg flex items-center justify-center transition-colors"
          >
            <ArrowUpIcon className="w-4 h-4" />
          </button>
        </form>
      ) : (
        <>
          {actionButtons.map(({ action, label, icon }) => (
            <Tooltip key={action} content={label} side="bottom">
              <button
                type="button"
                onClick={() => onAiAction(action)}
                aria-label={label}
                className="min-w-[34px] min-h-[34px] px-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors flex items-center justify-center"
              >
                {icon}
              </button>
            </Tooltip>
          ))}
          <Tooltip content="Custom AI instruction" side="bottom">
            <button
              type="button"
              onClick={() => setIsCustomInput(true)}
              aria-label="Custom AI edit"
              className="min-w-[34px] min-h-[34px] px-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors flex items-center justify-center"
            >
              <AiIcon className="w-4 h-4" />
            </button>
          </Tooltip>
          {canDelete && (
            <>
              <div className="w-px h-5 bg-border mx-0.5 flex-shrink-0" />
              <Tooltip content="Delete block" side="bottom">
                <button
                  type="button"
                  onClick={onDelete}
                  aria-label="Delete block"
                  className="min-w-[34px] min-h-[34px] px-2 rounded-lg text-muted-foreground hover:bg-red-500/10 hover:text-red-500 transition-colors flex items-center justify-center"
                >
                  <TrashIcon className="w-4 h-4" />
                </button>
              </Tooltip>
            </>
          )}
        </>
      )}
    </div>,
    document.body
  );
};

const BlockTypeSelector: React.FC<{
  element: HTMLElement;
  onSelect: (type: CanvasBlockType) => void;
  onClose: () => void;
}> = ({ element, onSelect, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const blockTypes: { type: CanvasBlockType; label: string; icon: React.ReactNode }[] = [
    { type: 'paragraph', label: 'Paragraph', icon: <TextIcon className="w-4 h-4" /> },
    { type: 'heading1', label: 'Heading 1', icon: <Heading1Icon className="w-4 h-4" /> },
    { type: 'heading2', label: 'Heading 2', icon: <Heading2Icon className="w-4 h-4" /> },
    { type: 'heading3', label: 'Heading 3', icon: <Heading3Icon className="w-4 h-4" /> },
    { type: 'task', label: 'Task List', icon: <CheckSquareIcon className="w-4 h-4" /> },
    { type: 'code', label: 'Code Block', icon: <CodeIcon className="w-4 h-4" /> },
  ];

  const rect = element.getBoundingClientRect();
  const menuWidth = 200;
  const menuHeight = 260;
  const clampedLeft = Math.max(12, Math.min(rect.left, window.innerWidth - menuWidth - 12));
  const preferredTop = rect.bottom + 6;
  const clampedTop =
    preferredTop + menuHeight > window.innerHeight - 12
      ? Math.max(12, rect.top - menuHeight - 6)
      : preferredTop;

  return ReactDOM.createPortal(
    <div
      ref={ref}
      className="fixed z-50 w-[200px] bg-card border border-border shadow-xl rounded-xl p-1.5 animate-scale-up"
      style={{ top: clampedTop, left: clampedLeft }}
    >
      <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Block Type
      </p>
      {blockTypes.map((item) => (
        <button
          key={item.type}
          type="button"
          onClick={() => onSelect(item.type)}
          className="w-full min-h-[36px] flex items-center gap-2.5 text-left px-2.5 py-1.5 text-sm text-foreground hover:bg-muted rounded-lg transition-colors"
        >
          <span className="text-muted-foreground">{item.icon}</span>
          <span>{item.label}</span>
        </button>
      ))}
    </div>,
    document.body
  );
};

const CanvasBlockComponent: React.FC<{
  block: CanvasBlock;
  index: number;
  totalBlocks: number;
  isSelected: boolean;
  isEditing: boolean;
  onSelect: (id: string) => void;
  onStartEdit: (id: string) => void;
  onEndEdit: () => void;
  onUpdate: (id: string, newBlockData: Partial<CanvasBlock>) => void;
  onDelete: (id: string, focusPrevious?: boolean) => void;
  onAdd: (afterId: string) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onDragStart: (e: React.DragEvent, id: string) => void;
}> = ({
  block,
  index,
  totalBlocks,
  isSelected,
  isEditing,
  onSelect,
  onStartEdit,
  onEndEdit,
  onUpdate,
  onDelete,
  onAdd,
  onMove,
  onDragStart,
}) => {
  const editableRef = useRef<HTMLElement>(null);
  const contentOnEditStart = useRef(block.content);
  const [isBlockSelectorOpen, setIsBlockSelectorOpen] = useState(false);

  useEffect(() => {
    if (isEditing) {
      contentOnEditStart.current = block.content;
      const el = editableRef.current;
      if (el) {
        el.textContent = block.content;
        el.focus();
        const range = document.createRange();
        const sel = window.getSelection();
        range.selectNodeContents(el);
        range.collapse(false);
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    }
  }, [isEditing, block.content]);

  const handleSave = () => {
    const newContent = editableRef.current?.textContent ?? '';
    if (newContent !== contentOnEditStart.current) {
      onUpdate(block.id, { content: newContent });
    }
    if (newContent.trim() === '/') {
      onDelete(block.id, true);
    }
    onEndEdit();
  };

  const handleInput = (e: React.FormEvent<HTMLElement>) => {
    const newContent = e.currentTarget.textContent || '';
    if (newContent.startsWith('/')) {
      setIsBlockSelectorOpen(true);
    } else {
      setIsBlockSelectorOpen(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && block.type !== 'code') {
      e.preventDefault();
      handleSave();
      onAdd(block.id);
    }
    if (e.key === 'Backspace' && (editableRef.current?.textContent || '') === '') {
      e.preventDefault();
      onDelete(block.id, true);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (editableRef.current) editableRef.current.textContent = contentOnEditStart.current;
      onEndEdit();
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    }
  };

  const handleSetBlockType = (type: CanvasBlockType) => {
    const el = editableRef.current;
    if (!el) return;
    const newContent = (el.textContent || '').replace(/^\/\S*/, '').trim();
    el.textContent = newContent;
    onUpdate(block.id, {
      type,
      content: newContent,
      meta: type === 'task' ? { checked: false } : undefined,
    });
    setIsBlockSelectorOpen(false);
    setTimeout(() => el.focus(), 0);
  };

  if (isEditing) {
    const commonProps = {
      ref: editableRef as React.RefObject<any>,
      contentEditable: true,
      suppressContentEditableWarning: true,
      onInput: handleInput,
      onKeyDown: handleKeyDown,
      onBlur: handleSave,
      className: 'w-full focus:outline-none text-foreground',
      'data-placeholder': "Type '/' for block types...",
    };

    let element: React.ReactNode;
    switch (block.type) {
      case 'heading1':
        element = <h1 {...commonProps} className={`${commonProps.className} text-2xl sm:text-3xl font-semibold tracking-tight`} />;
        break;
      case 'heading2':
        element = <h2 {...commonProps} className={`${commonProps.className} text-xl sm:text-2xl font-semibold tracking-tight`} />;
        break;
      case 'heading3':
        element = <h3 {...commonProps} className={`${commonProps.className} text-lg sm:text-xl font-semibold`} />;
        break;
      case 'code':
        element = (
          <pre className="bg-muted/70 border border-border p-3.5 rounded-xl text-sm font-mono whitespace-pre-wrap">
            <code
              {...commonProps}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.stopPropagation();
                  return;
                }
                handleKeyDown(e);
              }}
            />
          </pre>
        );
        break;
      case 'task':
        element = (
          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={!!block.meta?.checked}
              onChange={(e) => onUpdate(block.id, { meta: { ...block.meta, checked: e.target.checked } })}
              className="w-4 h-4 accent-primary mt-1 flex-shrink-0"
            />
            <div
              {...commonProps}
              className={`${commonProps.className} ${block.meta?.checked ? 'line-through text-muted-foreground' : ''}`}
            />
          </div>
        );
        break;
      default:
        element = <div {...commonProps} />;
        break;
    }

    return (
      <div className="relative rounded-xl border border-foreground/30 bg-card px-3.5 py-2.5">
        {element}
        {isBlockSelectorOpen && editableRef.current && (
          <BlockTypeSelector
            element={editableRef.current}
            onSelect={handleSetBlockType}
            onClose={() => setIsBlockSelectorOpen(false)}
          />
        )}
      </div>
    );
  }

  const renderFormattedContent = () => {
    const content = block.content || '';
    if (block.type === 'task') {
      return (
        <div className="flex items-start gap-3 not-prose">
          <input
            type="checkbox"
            checked={!!block.meta?.checked}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onUpdate(block.id, { meta: { ...block.meta, checked: e.target.checked } })}
            className="w-4 h-4 accent-primary mt-1 flex-shrink-0 cursor-pointer"
          />
          <div className={`flex-1 text-sm leading-relaxed ${block.meta?.checked ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{content || 'Empty task...'}</ReactMarkdown>
          </div>
        </div>
      );
    }

    if (block.type === 'heading1') {
      return <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground m-0">{content || 'Untitled heading'}</h1>;
    }
    if (block.type === 'heading2') {
      return <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground m-0">{content || 'Section heading'}</h2>;
    }
    if (block.type === 'heading3') {
      return <h3 className="text-lg font-semibold text-foreground m-0">{content || 'Subsection'}</h3>;
    }
    if (block.type === 'code') {
      return (
        <pre className="bg-muted/70 border border-border p-3.5 rounded-lg text-xs sm:text-sm font-mono overflow-x-auto m-0">
          <code>{content || '// Empty code block'}</code>
        </pre>
      );
    }

    return (
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
        {content || '*Click to edit or type `/` for block types...*'}
      </ReactMarkdown>
    );
  };

  return (
    <div
      className={`group flex items-start gap-1.5 rounded-xl border transition-colors px-2 py-1.5 ${
        isSelected
          ? 'border-foreground/30 bg-card shadow-xs'
          : 'border-transparent hover:border-border hover:bg-card/60'
      }`}
      onClick={() => onSelect(block.id)}
      onDoubleClick={() => onStartEdit(block.id)}
      draggable
      onDragStart={(e) => onDragStart(e, block.id)}
    >
      <div className="flex flex-col sm:flex-row items-center gap-0.5 pt-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex-shrink-0">
        <Tooltip content="Add block below" side="left">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAdd(block.id);
            }}
            aria-label="Add block below"
            className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <PlusIcon className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
        <Tooltip content="Drag to reorder" side="left">
          <button
            type="button"
            aria-label="Drag to reorder"
            className="hidden sm:flex w-7 h-7 items-center justify-center cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
        {/* Touch-friendly mobile move controls */}
        <div className="flex sm:hidden items-center gap-0.5">
          <button
            type="button"
            disabled={index === 0}
            onClick={(e) => {
              e.stopPropagation();
              onMove(block.id, 'up');
            }}
            aria-label="Move block up"
            className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground disabled:opacity-30"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={index === totalBlocks - 1}
            onClick={(e) => {
              e.stopPropagation();
              onMove(block.id, 'down');
            }}
            aria-label="Move block down"
            className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground disabled:opacity-30"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="prose-custom min-h-[1.75rem] cursor-text flex-1 min-w-0 py-0.5">
        {renderFormattedContent()}
      </div>
    </div>
  );
};

const CanvasAiInput: React.FC<{ onGenerate: (prompt: string) => void; isGenerating: boolean }> = ({
  onGenerate,
  isGenerating,
}) => {
  const [prompt, setPrompt] = useState('');
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim() && !isGenerating) {
      onGenerate(prompt.trim());
      setPrompt('');
    }
  };
  return (
    <form onSubmit={handleSubmit} className="px-4 py-3 border-t border-border bg-background pb-safe">
      <div className="max-w-3xl mx-auto relative flex items-center">
        <AiIcon className="absolute left-3.5 w-4 h-4 text-muted-foreground pointer-events-none" />
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={isGenerating}
          placeholder={isGenerating ? 'Drafting blocks...' : 'Ask AI to draft sections, outlines, or code blocks...'}
          className="w-full min-h-[44px] bg-card border border-border rounded-xl pl-10 pr-12 py-2.5 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none transition-colors"
        />
        <button
          type="submit"
          disabled={!prompt.trim() || isGenerating}
          aria-label="Generate canvas content"
          className="absolute right-1.5 min-w-[34px] min-h-[34px] flex items-center justify-center bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground transition-colors"
        >
          <ArrowUpIcon className="w-4 h-4" />
        </button>
      </div>
    </form>
  );
};

export const CanvasView: React.FC<{
  initialState?: CanvasState;
  onUpdate: (blocks: CanvasBlock[]) => void;
  onAiAction: (prompt: string, onChunk: (chunk: string) => void) => Promise<void>;
}> = ({ initialState, onUpdate, onAiAction }) => {
  const [blocks, setBlocks] = useState<CanvasBlock[]>(
    initialState?.blocks && initialState.blocks.length > 0 ? initialState.blocks : []
  );
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dragOverBlockId, setDragOverBlockId] = useState<string | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const blockRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());

  useEffect(() => {
    const handler = setTimeout(() => onUpdate(blocks), 450);
    return () => clearTimeout(handler);
  }, [blocks, onUpdate]);

  useEffect(() => {
    if (initialState?.blocks && JSON.stringify(initialState.blocks) !== JSON.stringify(blocks)) {
      setBlocks(initialState.blocks);
    }
  }, [initialState]);

  const wordCount = useMemo(() => {
    const joined = blocks.map((b) => b.content).join(' ').trim();
    return joined ? joined.split(/\s+/).length : 0;
  }, [blocks]);

  const handleUpdateBlock = (id: string, newBlockData: Partial<CanvasBlock>) =>
    setBlocks((current) => current.map((b) => (b.id === id ? { ...b, ...newBlockData } : b)));

  const handleDeleteBlock = (id: string, focusPrevious = false) => {
    if (blocks.length <= 1 && blocks[0]?.id === id) return;
    const blockIndex = blocks.findIndex((b) => b.id === id);
    if (focusPrevious && blockIndex > 0) setEditingBlockId(blocks[blockIndex - 1].id);
    if (selectedBlockId === id) setSelectedBlockId(null);
    setBlocks((current) => current.filter((b) => b.id !== id));
  };

  const handleAddBlock = (afterId: string) => {
    const newBlock: CanvasBlock = { id: simpleUuid(), type: 'paragraph', content: '' };
    const index = blocks.findIndex((b) => b.id === afterId);
    const newBlocks = [...blocks];
    newBlocks.splice(index + 1, 0, newBlock);
    setBlocks(newBlocks);
    setEditingBlockId(newBlock.id);
  };

  const handleMoveBlock = (id: string, direction: 'up' | 'down') => {
    setBlocks((current) => {
      const idx = current.findIndex((b) => b.id === id);
      if (idx === -1) return current;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
  };

  const handleExportMarkdown = () => {
    const markdown = serializeBlocksToMarkdown(blocks);
    if (!markdown) return;
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nexus-canvas-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = () => {
    const markdown = serializeBlocksToMarkdown(blocks);
    if (!markdown) return;
    navigator.clipboard?.writeText(markdown).then(() => {
      setCopiedMarkdown(true);
      setTimeout(() => setCopiedMarkdown(false), 1800);
    }).catch(() => {});
  };

  const handleAiBlockAction = async (action: AiAction | { custom: string }) => {
    if (!selectedBlockId) return;
    const block = blocks.find((b) => b.id === selectedBlockId);
    if (!block) return;

    let userPrompt = '';
    if (typeof action === 'string') {
      const prompts: Record<AiAction, string> = {
        improve: `Improve the writing of the following text, correcting grammar and making it more clear and engaging. Return only the improved text.`,
        summarize: `Summarize the following text concisely. Return only the summary.`,
        shorter: `Make the following text shorter and more to-the-point. Return only the shortened text.`,
        continue: `Continue writing from the following text. Return only the new text that follows.`,
      };
      userPrompt = prompts[action];
    } else {
      userPrompt = action.custom;
    }

    const fullPrompt = `${userPrompt}\n\nOriginal Text:\n---\n${block.content}\n---`;
    const originalContent = block.content;
    handleUpdateBlock(selectedBlockId, { content: action === 'continue' ? originalContent + '...' : '...' });

    let newContent = '';
    const onChunk = (chunk: string) => {
      if (newContent === '...') newContent = '';
      newContent += chunk;
      setBlocks((currentBlocks) =>
        currentBlocks.map((b) =>
          b.id === selectedBlockId ? { ...b, content: (action === 'continue' ? originalContent : '') + newContent } : b
        )
      );
    };
    try {
      await onAiAction(fullPrompt, onChunk);
    } catch {
      handleUpdateBlock(selectedBlockId, { content: originalContent });
    } finally {
      setSelectedBlockId(null);
    }
  };

  const handleGenerate = async (prompt: string) => {
    setIsGenerating(true);
    const newBlockId = simpleUuid();
    setBlocks((prev) => [...prev, { id: newBlockId, type: 'paragraph', content: '' }]);

    let fullResponse = '';
    const onChunk = (chunk: string) => {
      fullResponse += chunk;
      handleUpdateBlock(newBlockId, { content: fullResponse + '...' });
    };

    try {
      await onAiAction(prompt, onChunk);
      const parseAndCreateBlocks = (content: string): Omit<CanvasBlock, 'id'>[] => {
        const chunks = content.split(/\n\s*\n/).filter((c) => c.trim());
        return chunks.map((chunk) => {
          if (chunk.startsWith('# ')) return { type: 'heading1', content: chunk.substring(2) };
          if (chunk.startsWith('## ')) return { type: 'heading2', content: chunk.substring(3) };
          if (chunk.startsWith('### ')) return { type: 'heading3', content: chunk.substring(4) };
          return { type: 'paragraph', content: chunk };
        });
      };
      const newGeneratedBlocks = parseAndCreateBlocks(fullResponse).map((b) => ({ ...b, id: simpleUuid() }));
      setBlocks((prev) => [...prev.filter((b) => b.id !== newBlockId), ...newGeneratedBlocks]);
    } catch {
      handleDeleteBlock(newBlockId);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedBlockId(id);
    e.dataTransfer.effectAllowed = 'move';
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (!draggedBlockId || !dragOverBlockId || draggedBlockId === dragOverBlockId) return;
    const fromIndex = blocks.findIndex((b) => b.id === draggedBlockId);
    const toIndex = blocks.findIndex((b) => b.id === dragOverBlockId);
    const newBlocks = [...blocks];
    const [removed] = newBlocks.splice(fromIndex, 1);
    newBlocks.splice(toIndex, 0, removed);
    setBlocks(newBlocks);
    setDraggedBlockId(null);
    setDragOverBlockId(null);
  };

  const selectedEl = selectedBlockId ? blockRefs.current.get(selectedBlockId) : null;

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full overflow-hidden bg-background text-foreground">
      <header className="flex items-center justify-between gap-3 px-4 sm:px-6 min-h-[3.5rem] py-1.5 border-b border-border flex-shrink-0 bg-background">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Document Canvas</h2>
          <span className="hidden sm:inline-flex items-center gap-2 text-xs text-muted-foreground font-mono">
            <span>
              <AnimatedCounter value={blocks.length} /> block{blocks.length === 1 ? '' : 's'}
            </span>
            <span className="opacity-40">·</span>
            <span>
              <AnimatedCounter value={wordCount} /> word{wordCount === 1 ? '' : 's'}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const newBlock: CanvasBlock = { id: simpleUuid(), type: 'paragraph', content: '' };
              setBlocks((prev) => [...prev, newBlock]);
              setEditingBlockId(newBlock.id);
            }}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-[36px] px-2.5 rounded-xl sm:rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium text-foreground inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <PlusIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Add Block</span>
          </button>

          <Tooltip content="Copy as Markdown" side="bottom">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              disabled={blocks.length === 0}
              aria-label="Copy Markdown"
              className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] px-2.5 rounded-xl sm:rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-40 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {copiedMarkdown ? <CheckIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-500" /> : <CopyIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
              <span className="hidden md:inline">{copiedMarkdown ? 'Copied' : 'Copy MD'}</span>
            </button>
          </Tooltip>

          <Tooltip content="Download .md file" side="bottom">
            <button
              type="button"
              onClick={handleExportMarkdown}
              disabled={blocks.length === 0}
              aria-label="Export as Markdown"
              className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] px-2.5 rounded-xl sm:rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <DownloadIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Export .md</span>
            </button>
          </Tooltip>
        </div>
      </header>

      <main
        className="flex-1 min-h-0 overflow-y-auto scroll-pane overscroll-contain pb-safe"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('.group')) return;
          setSelectedBlockId(null);
          setEditingBlockId(null);
        }}
      >
        <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 sm:py-10" onDrop={handleDrop} onDragOver={(e) => e.preventDefault()}>
          {blocks.length > 0 ? (
            <div className="space-y-1.5">
              {blocks.map((block, index) => (
                <div
                  key={block.id}
                  ref={(el) => {
                    if (el) blockRefs.current.set(block.id, el);
                    else blockRefs.current.delete(block.id);
                  }}
                  onDragEnter={() => setDragOverBlockId(block.id)}
                  className={`transition-all duration-150 rounded-xl ${
                    dragOverBlockId === block.id ? 'bg-muted/80 pt-6' : ''
                  }`}
                >
                  <div className={draggedBlockId === block.id ? 'opacity-30' : ''}>
                    <CanvasBlockComponent
                      block={block}
                      index={index}
                      totalBlocks={blocks.length}
                      isSelected={selectedBlockId === block.id}
                      isEditing={editingBlockId === block.id}
                      onSelect={setSelectedBlockId}
                      onStartEdit={setEditingBlockId}
                      onEndEdit={() => setEditingBlockId(null)}
                      onUpdate={handleUpdateBlock}
                      onDelete={handleDeleteBlock}
                      onAdd={handleAddBlock}
                      onMove={handleMoveBlock}
                      onDragStart={handleDragStart}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-16 px-6 border border-dashed border-border rounded-2xl bg-card/50">
              <h3 className="text-base font-semibold text-foreground">Start a structured document</h3>
              <p className="mt-1.5 text-sm text-muted-foreground max-w-md mx-auto">
                Draft outlines, technical specs, or notes with slash commands (<code className="font-mono text-foreground">/</code>) or ask AI to generate blocks below.
              </p>
              <button
                type="button"
                onClick={() => {
                  const first = { id: simpleUuid(), type: 'heading1' as const, content: '' };
                  setBlocks([first]);
                  setEditingBlockId(first.id);
                }}
                className="mt-5 min-h-[40px] inline-flex items-center gap-2 text-xs font-semibold bg-primary text-primary-foreground rounded-lg py-2 px-4 hover:bg-primary/90 transition-colors"
              >
                <PlusIcon className="w-4 h-4" />
                Add First Block
              </button>
            </div>
          )}
        </div>
      </main>

      <CanvasAiInput onGenerate={handleGenerate} isGenerating={isGenerating} />

      {selectedBlockId && selectedEl && (
        <BlockActionToolbar
          element={selectedEl}
          onAiAction={handleAiBlockAction}
          onEdit={() => {
            setEditingBlockId(selectedBlockId);
            setSelectedBlockId(null);
          }}
          onDelete={() => handleDeleteBlock(selectedBlockId)}
          canDelete={blocks.length > 1}
          onClose={() => setSelectedBlockId(null)}
        />
      )}
    </div>
  );
};