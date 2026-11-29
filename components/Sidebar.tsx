import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { type Conversation, type ViewMode, Role, type ModelOutput, type Folder } from '../types';
import {
  NexusAILogo,
  BotIcon,
  BrainCircuitIcon,
  CanvasIcon,
  ChatIcon,
  FileUpIcon,
  SettingsIcon,
  PencilIcon,
  TrashIcon,
  CheckIcon,
  XIcon,
  SearchIcon,
  PlugZapIcon,
  FolderIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  PlusIcon,
  ChevronRightIcon,
  SpinnerIcon,
  CommandIcon,
  TuneIcon,
  GitForkIcon,
  MoreHorizontal,
  MoveToFolderIcon,
  MessageSquareIcon,
  ZapIcon,
  PinIcon,
  CopyIcon,
  DownloadIcon,
  FileTextIcon,
} from './Icons';
import { motion } from 'framer-motion';
import { FolderChip } from './ui/rare';
import { useSettingsContext } from '../contexts/AppContexts';
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
} from './ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from './ui/dropdown-menu';

interface SidebarProps {
  isHistoryPanelCollapsed: boolean;
  isMobile: boolean;
  onCloseHistoryPanel?: () => void;
  onCloseMenu?: () => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  conversations: Conversation[];
  activeConversationId: string;
  setActiveConversationId: (id: string) => void;
  onNewChat: (folderId?: string) => void;
  onRenameConversation: (id: string, newTitle: string) => void;
  onTogglePinConversation?: (id: string) => void;
  onDuplicateConversation?: (id: string) => void;
  onCopyConversationTranscript?: (id: string) => void;
  onExportConversationMarkdown?: (id: string) => void;
  onOpenConversationInView?: (id: string, view: ViewMode) => void;
  onDeleteConversation: (id: string, title: string) => void;
  onOpenCommandPalette: () => void;
  folders: Folder[];
  onAddFolder: (name: string) => void;
  onRenameFolder: (id: string, newName: string) => void;
  onDeleteFolder: (id: string) => void;
  onToggleFolder: (id: string) => void;
  onMoveConversationToFolder: (convId: string, folderId: string | null) => void;
  generatingConversations: Set<string>;
  onOpenProfile: () => void;
  onGoHome?: () => void;
}

const formatRelativeTime = (timestamp: number): string => {
  const now = Date.now();
  const seconds = Math.floor((now - timestamp) / 1000);

  if (seconds < 2) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days}d ago`;

  return new Date(timestamp).toLocaleDateString();
};

const RenamingLabel: React.FC<{ title: string }> = ({ title }) => {
  const [displayedTitle, setDisplayedTitle] = useState(title);
  const prevTitleRef = useRef(title);

  useEffect(() => {
    if (title !== 'New Chat' && prevTitleRef.current !== title) {
      let i = 0;
      setDisplayedTitle('');
      const interval = setInterval(() => {
        i++;
        if (i > title.length) {
          clearInterval(interval);
        } else {
          setDisplayedTitle(title.substring(0, i));
        }
      }, 35);

      prevTitleRef.current = title;
      return () => clearInterval(interval);
    } else {
      setDisplayedTitle(title);
      prevTitleRef.current = title;
    }
  }, [title]);

  return <>{displayedTitle}</>;
};

const NavRailItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  isActive: boolean;
  isHovered?: boolean;
  onHover?: () => void;
  onClick: () => void;
}> = ({ icon, label, isActive, isHovered, onHover, onClick }) => {
  return (
    <Tooltip content={label} side="right" sideOffset={10}>
      <button
        type="button"
        onClick={onClick}
        onMouseEnter={onHover}
        className={`relative w-10 h-10 mx-auto flex items-center justify-center rounded-lg transition-colors active:scale-95 ${
          isActive
            ? 'text-foreground'
            : 'text-muted-foreground hover:text-foreground'
        }`}
        aria-label={label}
        aria-current={isActive ? 'page' : undefined}
      >
        {isHovered && !isActive && (
          <motion.span
            layoutId="proximity-rail-hover"
            className="absolute inset-0 rounded-lg bg-muted/80 -z-10"
            transition={{ type: 'spring', stiffness: 480, damping: 34 }}
          />
        )}
        {isActive && (
          <motion.span
            layoutId="proximity-rail-active"
            className="absolute inset-0 rounded-lg bg-muted border border-border shadow-xs -z-10"
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
          />
        )}
        {isActive && (
          <span className="absolute -left-2.5 top-2 bottom-2 w-[3px] rounded-r-full bg-foreground" />
        )}
        {icon}
      </button>
    </Tooltip>
  );
};

const HistoryPanel: React.FC<
  Omit<SidebarProps, 'viewMode' | 'setViewMode' | 'onOpenProfile' | 'onGoHome'> & { fullWidth?: boolean }
> = (props) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddingFolder, setIsAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [deletingFolderId, setDeletingFolderId] = useState<string | null>(null);
  const [draggedConvId, setDraggedConvId] = useState<string | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

  const { conversations, folders, onAddFolder, fullWidth } = props;

  const handleStartRename = (convId: string) => {
    const conv = conversations.find((c) => c.id === convId);
    if (conv) {
      setEditingId(conv.id);
      setEditingTitle(conv.title);
    }
  };
  const handleConfirmRename = () => {
    if (editingId && editingTitle.trim()) props.onRenameConversation(editingId, editingTitle.trim());
    setEditingId(null);
  };
  const handleCancelRename = () => setEditingId(null);
  const handleStartFolderRename = (folder: Folder) => {
    setEditingFolderId(folder.id);
    setEditingFolderName(folder.name);
  };
  const handleConfirmFolderRename = () => {
    if (editingFolderId && editingFolderName.trim()) props.onRenameFolder(editingFolderId, editingFolderName.trim());
    setEditingFolderId(null);
  };
  const handleConfirmFolderDelete = () => {
    if (deletingFolderId) props.onDeleteFolder(deletingFolderId);
    setDeletingFolderId(null);
  };
  const handleAddNewFolder = () => {
    if (newFolderName.trim()) onAddFolder(newFolderName.trim());
    setIsAddingFolder(false);
    setNewFolderName('');
  };
  const handleDrop = (folderId: string | null) => {
    if (draggedConvId) props.onMoveConversationToFolder(draggedConvId, folderId);
    setDragOverFolderId(null);
    setDraggedConvId(null);
  };
  const handleDragEnd = () => {
    setDraggedConvId(null);
    setDragOverFolderId(null);
  };

  const sortedConversations = useMemo(
    () =>
      [...conversations].sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.lastActivity - a.lastActivity;
      }),
    [conversations]
  );

  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const lowercasedQuery = searchQuery.toLowerCase();
    return sortedConversations.filter(
      (conv) =>
        conv.title.toLowerCase().includes(lowercasedQuery) ||
        conv.messages.some((msg) => {
          if (msg.role === Role.User) return msg.content.join(' ').toLowerCase().includes(lowercasedQuery);
          if (msg.role === Role.Model && msg.modelOutputs)
            return Object.values(msg.modelOutputs)
              .filter((o): o is ModelOutput => !!o)
              .some((o) =>
                o.responses[o.activeResponseIndex]?.content.join(' ').toLowerCase().includes(lowercasedQuery)
              );
          return false;
        })
    );
  }, [searchQuery, sortedConversations]);

  const handleConversationClick = (id: string) => {
    props.setActiveConversationId(id);
    if (props.isMobile) props.onCloseMenu?.();
  };

  const folderToDelete = folders.find((f) => f.id === deletingFolderId);
  const isSearching = searchQuery.trim().length > 0;

  const renderSmartMenuBody = (conv: Conversation, mode: 'context' | 'dropdown') => {
    const MenuLabel = mode === 'context' ? ContextMenuLabel : DropdownMenuLabel;
    const MenuItem = mode === 'context' ? ContextMenuItem : DropdownMenuItem;
    const MenuSeparator = mode === 'context' ? ContextMenuSeparator : DropdownMenuSeparator;
    const MenuSub = mode === 'context' ? ContextMenuSub : DropdownMenuSub;
    const MenuSubTrigger = mode === 'context' ? ContextMenuSubTrigger : DropdownMenuSubTrigger;
    const MenuSubContent = mode === 'context' ? ContextMenuSubContent : DropdownMenuSubContent;
    const hasMessages = conv.messages.length > 0;

    return (
      <>
        <MenuLabel className="flex items-center justify-between gap-2 pb-1.5">
          <span className="truncate max-w-[140px] text-foreground/85">{conv.title}</span>
          <span className="text-[10px] font-mono text-muted-foreground/80 flex-shrink-0">
            {hasMessages ? `${conv.messages.length} msg${conv.messages.length === 1 ? '' : 's'}` : 'Empty'}
          </span>
        </MenuLabel>
        <MenuSeparator />

        {props.onTogglePinConversation && (
          <MenuItem onSelect={() => props.onTogglePinConversation?.(conv.id)}>
            <PinIcon className={`w-3.5 h-3.5 ${conv.pinned ? 'text-primary fill-primary/20' : 'text-muted-foreground'}`} />
            <span>{conv.pinned ? 'Unpin chat' : 'Pin to top'}</span>
          </MenuItem>
        )}

        <MenuItem onSelect={() => handleStartRename(conv.id)}>
          <PencilIcon className="w-3.5 h-3.5 text-muted-foreground" />
          <span>Rename</span>
        </MenuItem>

        {props.onDuplicateConversation && (
          <MenuItem
            onSelect={() => {
              props.onDuplicateConversation?.(conv.id);
              if (props.isMobile) props.onCloseMenu?.();
            }}
          >
            <CopyIcon className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Duplicate chat</span>
          </MenuItem>
        )}

        {props.onOpenConversationInView && hasMessages && (
          <>
            <MenuSeparator />
            <MenuItem
              onSelect={() => {
                props.onOpenConversationInView?.(conv.id, 'canvas');
                if (props.isMobile) props.onCloseMenu?.();
              }}
            >
              <CanvasIcon className="w-3.5 h-3.5 text-muted-foreground" />
              <span>Open in Canvas</span>
            </MenuItem>
            <MenuItem
              onSelect={() => {
                props.onOpenConversationInView?.(conv.id, 'graph');
                if (props.isMobile) props.onCloseMenu?.();
              }}
            >
              <GitForkIcon className="w-3.5 h-3.5 text-muted-foreground" />
              <span>View Graph</span>
            </MenuItem>
          </>
        )}

        <MenuSeparator />
        <MenuSub>
          <MenuSubTrigger>
            <MoveToFolderIcon className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Move to folder</span>
          </MenuSubTrigger>
          <MenuSubContent>
            {conv.folderId && (
              <MenuItem onSelect={() => props.onMoveConversationToFolder(conv.id, null)}>
                <MessageSquareIcon className="w-3.5 h-3.5 text-muted-foreground" />
                <span>Main History</span>
              </MenuItem>
            )}
            {folders.map((f) => {
              const isCurrent = f.id === conv.folderId;
              return (
                <MenuItem
                  key={f.id}
                  disabled={isCurrent}
                  onSelect={() => props.onMoveConversationToFolder(conv.id, f.id)}
                >
                  <FolderIcon className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="truncate flex-1">{f.name}</span>
                  {isCurrent && <CheckIcon className="w-3.5 h-3.5 text-primary ml-auto" />}
                </MenuItem>
              );
            })}
            {(conv.folderId || folders.length > 0) && <MenuSeparator />}
            <MenuItem onSelect={() => setIsAddingFolder(true)}>
              <FolderPlusIcon className="w-3.5 h-3.5 text-primary" />
              <span>New folder...</span>
            </MenuItem>
          </MenuSubContent>
        </MenuSub>

        {(props.onCopyConversationTranscript || props.onExportConversationMarkdown) && (
          <>
            <MenuSeparator />
            {props.onCopyConversationTranscript && (
              <MenuItem
                disabled={!hasMessages}
                onSelect={() => props.onCopyConversationTranscript?.(conv.id)}
              >
                <FileTextIcon className="w-3.5 h-3.5 text-muted-foreground" />
                <span>Copy transcript</span>
              </MenuItem>
            )}
            {props.onExportConversationMarkdown && (
              <MenuItem
                disabled={!hasMessages}
                onSelect={() => props.onExportConversationMarkdown?.(conv.id)}
              >
                <DownloadIcon className="w-3.5 h-3.5 text-muted-foreground" />
                <span>Export Markdown</span>
              </MenuItem>
            )}
          </>
        )}

        <MenuSeparator />
        <MenuItem
          destructive
          onSelect={() => props.onDeleteConversation(conv.id, conv.title)}
        >
          <TrashIcon className="w-3.5 h-3.5" />
          <span>Delete</span>
        </MenuItem>
      </>
    );
  };

  const renderConversationItem = (conv: Conversation) => {
    const isGenerating = props.generatingConversations.has(conv.id);
    const isActive = props.activeConversationId === conv.id;

    return editingId === conv.id ? (
      <div key={conv.id} className="flex items-center w-full bg-accent rounded-lg p-1.5 my-1">
        <input
          type="text"
          value={editingTitle}
          onChange={(e) => setEditingTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleConfirmRename();
            if (e.key === 'Escape') handleCancelRename();
          }}
          className="bg-transparent w-full text-foreground focus:outline-none px-2 text-base sm:text-sm"
          autoFocus
          onBlur={handleCancelRename}
        />
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleConfirmRename}
          aria-label="Save title"
          className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
        >
          <CheckIcon className="w-4 h-4" />
        </button>
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleCancelRename}
          aria-label="Cancel rename"
          className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
        >
          <XIcon className="w-4 h-4" />
        </button>
      </div>
    ) : (
      <ContextMenu key={conv.id}>
        <ContextMenuTrigger asChild>
          <div
            className={`group relative transition-opacity my-0.5 ${draggedConvId === conv.id ? 'opacity-40' : ''}`}
            draggable={!props.isMobile}
            onDragStart={() => setDraggedConvId(conv.id)}
            onDragEnd={handleDragEnd}
          >
            <button
              type="button"
              onClick={() => handleConversationClick(conv.id)}
              className={`w-full min-h-[48px] sm:min-h-[40px] text-left pl-3 pr-12 sm:pr-10 py-2.5 sm:py-2 rounded-xl transition-colors duration-150 ${
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'hover:bg-accent/70 text-muted-foreground hover:text-foreground'
              }`}
            >
              <div className="flex justify-between items-start gap-2">
                <div className="flex flex-col items-start min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 w-full min-w-0">
                    {conv.pinned && (
                      <PinIcon className="w-3 h-3 text-primary/80 flex-shrink-0" aria-label="Pinned" />
                    )}
                    <span className="truncate font-medium flex-1 text-[13.5px] sm:text-sm leading-snug">
                      <RenamingLabel title={conv.title} />
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground/75 mt-0.5 tabular-nums">
                    {formatRelativeTime(conv.lastActivity)}
                  </span>
                </div>
                {isGenerating && <SpinnerIcon className="w-4 h-4 animate-spin-slow text-primary flex-shrink-0 mt-0.5" />}
              </div>
            </button>
            <div
              className={`absolute right-1 top-1/2 -translate-y-1/2 flex sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity items-center rounded-xl sm:rounded-lg ${
                isActive ? 'bg-primary/10' : 'bg-background/85 sm:bg-muted/90'
              }`}
            >
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`More actions for ${conv.title}`}
                    className="min-w-[44px] min-h-[44px] sm:min-w-[30px] sm:min-h-[30px] flex items-center justify-center text-muted-foreground hover:text-foreground transition-transform active:scale-90 rounded-xl sm:rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="bottom">
                  {renderSmartMenuBody(conv, 'dropdown')}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent>
          {renderSmartMenuBody(conv, 'context')}
        </ContextMenuContent>
      </ContextMenu>
    );
  };

  const conversationsByFolder = useMemo(
    () =>
      sortedConversations.reduce((acc, conv) => {
        const folderId = conv.folderId || 'root';
        if (!acc[folderId]) acc[folderId] = [];
        acc[folderId].push(conv);
        return acc;
      }, {} as Record<string, Conversation[]>),
    [sortedConversations]
  );

  return (
    <div
      className={`flex flex-col h-full bg-background ${
        fullWidth ? 'w-full px-3 pt-2 pb-1' : 'border-r border-border w-64 p-3'
      } text-sm min-h-0`}
    >
      <div className="flex items-center justify-between w-full mb-2 px-1">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Chats</h2>
        <div className="flex items-center gap-1">
          <Tooltip content="New Folder" side="bottom" sideOffset={6}>
            <button
              onClick={() => setIsAddingFolder(true)}
              aria-label="Create new folder"
              className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-xl sm:rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors active:scale-90"
            >
              <FolderPlusIcon className="w-4 h-4" />
            </button>
          </Tooltip>
          <Tooltip content="New Chat" side="bottom" sideOffset={6}>
            <button
              onClick={() => {
                props.onNewChat();
                if (props.isMobile) props.onCloseMenu?.();
              }}
              aria-label="New chat"
              className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-xl sm:rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors active:scale-90"
            >
              <PlusIcon className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      </div>

      <div
        className="flex-1 flex flex-col min-h-0 w-full"
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => handleDrop(null)}
        onDragEnter={() => setDragOverFolderId('root')}
        onDragLeave={() => setDragOverFolderId(null)}
      >
        <div className="mb-2.5 flex-shrink-0">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              placeholder="Search chats..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[36px] bg-muted/70 border border-transparent rounded-xl pl-9 pr-11 sm:pr-9 py-2 sm:py-1.5 text-base sm:text-sm focus:border-primary focus:bg-background focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] sm:min-w-[30px] sm:min-h-[30px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
              >
                <XIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div
          className={`flex-1 min-h-0 overflow-y-auto scroll-pane overscroll-contain pr-1 -mr-1 pb-4 transition-colors ${
            dragOverFolderId === 'root' ? 'bg-accent/50 rounded-lg' : ''
          }`}
        >
          {isAddingFolder && (
            <div className="flex items-center w-full bg-accent rounded-lg p-1.5 my-1">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddNewFolder();
                  if (e.key === 'Escape') setIsAddingFolder(false);
                }}
                className="bg-transparent w-full text-foreground focus:outline-none px-2 text-base sm:text-sm"
                placeholder="Folder name..."
                autoFocus
                onBlur={() => setIsAddingFolder(false)}
              />
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleAddNewFolder}
                aria-label="Create folder"
                className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
              >
                <CheckIcon className="w-4 h-4" />
              </button>
            </div>
          )}

          {isSearching ? (
            filteredConversations.length > 0 ? (
              filteredConversations.map(renderConversationItem)
            ) : (
              <p className="px-3 text-xs text-muted-foreground text-center mt-6">No matching conversations.</p>
            )
          ) : (
            <>
              {folders.map((folder) => (
                <div
                  key={folder.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    e.stopPropagation();
                    handleDrop(folder.id);
                  }}
                  onDragEnter={(e) => {
                    e.stopPropagation();
                    setDragOverFolderId(folder.id);
                  }}
                  onDragLeave={(e) => {
                    e.stopPropagation();
                    setDragOverFolderId(null);
                  }}
                  className={`rounded-lg transition-all duration-200 ${
                    dragOverFolderId === folder.id ? 'bg-accent/50' : ''
                  }`}
                >
                  {editingFolderId === folder.id ? (
                    <div className="flex items-center w-full bg-accent rounded-lg p-1.5 my-1">
                      <input
                        type="text"
                        value={editingFolderName}
                        onChange={(e) => setEditingFolderName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleConfirmFolderRename();
                          if (e.key === 'Escape') setEditingFolderId(null);
                        }}
                        className="bg-transparent w-full text-foreground focus:outline-none px-2 text-base sm:text-sm"
                        autoFocus
                        onBlur={() => setEditingFolderId(null)}
                      />
                      <button
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={handleConfirmFolderRename}
                        aria-label="Save folder name"
                        className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
                      >
                        <CheckIcon className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="group relative flex items-center">
                      <button
                        type="button"
                        onClick={() => props.onToggleFolder(folder.id)}
                        className="flex items-center gap-2 w-full min-h-[48px] sm:min-h-[36px] text-left px-2.5 py-2.5 sm:py-2 pr-32 sm:pr-24 rounded-xl sm:rounded-lg hover:bg-accent/70 font-medium text-foreground"
                      >
                        <ChevronRightIcon
                          className={`w-3.5 h-3.5 flex-shrink-0 text-muted-foreground transition-transform ${folder.isOpen ? 'rotate-90' : ''}`}
                        />
                        <FolderChip isOpen={folder.isOpen} count={(conversationsByFolder[folder.id] || []).length} />
                        <span className="truncate flex-1 text-xs sm:text-sm">{folder.name}</span>
                      </button>
                      <div className="absolute right-1 top-1/2 -translate-y-1/2 flex sm:hidden sm:group-hover:flex items-center bg-background/85 sm:bg-muted rounded-xl sm:rounded-lg">
                        <Tooltip content="New Chat in Folder" side="top">
                          <button
                            onClick={() => {
                              props.onNewChat(folder.id);
                              if (props.isMobile) props.onCloseMenu?.();
                            }}
                            aria-label="New chat in folder"
                            className="min-w-[38px] min-h-[38px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
                          >
                            <PlusIcon className="w-3.5 h-3.5" />
                          </button>
                        </Tooltip>
                        <Tooltip content="Rename Folder" side="top">
                          <button
                            onClick={() => handleStartFolderRename(folder)}
                            aria-label="Rename folder"
                            className="min-w-[38px] min-h-[38px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
                          >
                            <PencilIcon className="w-3.5 h-3.5" />
                          </button>
                        </Tooltip>
                        <Tooltip content="Delete Folder" side="top">
                          <button
                            onClick={() => setDeletingFolderId(folder.id)}
                            aria-label="Delete folder"
                            className="min-w-[38px] min-h-[38px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-red-500"
                          >
                            <TrashIcon className="w-3.5 h-3.5" />
                          </button>
                        </Tooltip>
                      </div>
                    </div>
                  )}
                  {folder.isOpen && (
                    <div className="pl-4 border-l border-border/60 ml-3.5">
                      {(conversationsByFolder[folder.id] || []).map(renderConversationItem)}
                    </div>
                  )}
                </div>
              ))}
              {(conversationsByFolder['root'] || []).map(renderConversationItem)}
            </>
          )}
          {!isSearching && conversations.length === 0 && (
            <p className="px-3 text-xs text-muted-foreground text-center mt-6">No conversations yet.</p>
          )}
        </div>
      </div>

      {deletingFolderId && folderToDelete && (
        <ConfirmationModal
          title="Delete Folder"
          message={`Are you sure you want to delete "${folderToDelete.name}"? Chats inside will be moved to the main history.`}
          onConfirm={handleConfirmFolderDelete}
          onCancel={() => setDeletingFolderId(null)}
        />
      )}
    </div>
  );
};

export const Sidebar: React.FC<SidebarProps> = (props) => {
  const { viewMode, setViewMode, isHistoryPanelCollapsed, onCloseMenu, isMobile } = props;
  const { userName, userAvatar } = useSettingsContext();
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);

  const navItems: { view: ViewMode; label: string; icon: React.ReactNode }[] = [
    { view: 'chat', label: 'Chat', icon: <ChatIcon className="w-[18px] h-[18px]" /> },
    { view: 'agents', label: 'Agents', icon: <BotIcon className="w-[18px] h-[18px]" /> },
    { view: 'canvas', label: 'Canvas', icon: <CanvasIcon className="w-[18px] h-[18px]" /> },
    { view: 'graph', label: 'Graph', icon: <GitForkIcon className="w-[18px] h-[18px]" /> },
    { view: 'memory', label: 'Memory', icon: <BrainCircuitIcon className="w-[18px] h-[18px]" /> },
    { view: 'rag', label: 'Documents', icon: <FileUpIcon className="w-[18px] h-[18px]" /> },
    { view: 'prompt-engineering', label: 'Tune', icon: <TuneIcon className="w-[18px] h-[18px]" /> },
    { view: 'automation', label: 'Workflows', icon: <ZapIcon className="w-[18px] h-[18px]" /> },
    { view: 'tools', label: 'Tools', icon: <PlugZapIcon className="w-[18px] h-[18px]" /> },
  ];

  // Dedicated mobile drawer experience with labeled navigation + full-width history
  if (isMobile) {
    return (
      <aside className="w-[86vw] max-w-[340px] h-full min-h-0 bg-background border-r border-border flex flex-col pt-safe pb-safe shadow-2xl overflow-hidden">
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-4 min-h-[3.5rem] py-1.5 border-b border-border/80 flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              props.onGoHome?.();
              onCloseMenu?.();
            }}
            aria-label="Go to Nexus AI Home"
            className="min-h-[44px] flex items-center gap-2.5 rounded-lg py-1 pr-2 hover:opacity-85 transition-opacity text-left"
          >
            <NexusAILogo className="w-8 h-8" />
            <span className="font-bold text-base tracking-tight text-foreground">Nexus AI</span>
          </button>
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                props.onOpenCommandPalette();
                onCloseMenu?.();
              }}
              aria-label="Open command palette"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <CommandIcon className="w-5 h-5" />
            </button>
            <button
              onClick={onCloseMenu}
              aria-label="Close navigation menu"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <XIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Labeled Workspace Navigation Grid */}
        <div className="p-3 border-b border-border/70 flex-shrink-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1 mb-2">
            Workspace
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {navItems.map((item) => {
              const isActive = viewMode === item.view;
              return (
                <button
                  key={item.view}
                  onClick={() => {
                    setViewMode(item.view);
                    onCloseMenu?.();
                  }}
                  className={`min-h-[48px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-sm font-medium transition-colors active:scale-[0.98] ${
                    isActive
                      ? 'bg-primary/12 text-primary'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                  }`}
                >
                  <span className="flex-shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Full-Width Chat History */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <HistoryPanel {...props} fullWidth />
        </div>

        {/* Drawer Footer: Profile & Settings */}
        <div className="p-3 border-t border-border/80 flex items-center justify-between gap-2 flex-shrink-0 bg-muted/20">
          <button
            onClick={() => {
              props.onOpenProfile();
              onCloseMenu?.();
            }}
            className="flex items-center gap-2.5 min-h-[44px] flex-1 min-w-0 px-2 py-1.5 rounded-xl hover:bg-muted transition-colors text-left"
          >
            <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground border border-border flex items-center justify-center font-semibold text-xs font-mono flex-shrink-0">
              {userAvatar}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">{userName}</p>
              <p className="text-[11px] text-muted-foreground">Profile</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('settings');
              onCloseMenu?.();
            }}
            aria-label="Settings"
            className={`min-h-[44px] px-3 flex items-center gap-2 rounded-lg text-sm font-medium transition-colors ${
              viewMode === 'settings'
                ? 'bg-muted text-foreground border border-border'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            <SettingsIcon className="w-4 h-4" />
            <span>Settings</span>
          </button>
        </div>
      </aside>
    );
  }

  // Desktop Proximity Navigation Rail + Collapsible History Panel
  return (
    <aside className="flex flex-shrink-0 z-30 h-full">
      <div
        onMouseLeave={() => setHoveredNav(null)}
        className="bg-background flex flex-col py-3 px-2.5 items-center justify-between border-r border-border w-[60px]"
      >
        <div className="w-full space-y-1">
          <div className="w-full mb-3 flex justify-center">
            <Tooltip content="Home" side="right" sideOffset={10}>
              <button
                type="button"
                onClick={() => {
                  props.onGoHome?.();
                  onCloseMenu?.();
                }}
                aria-label="Go to Nexus AI Home"
                className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-muted/80 transition-colors active:scale-95"
              >
                <NexusAILogo className="w-8 h-8" />
              </button>
            </Tooltip>
          </div>
          {navItems.map((item) => (
            <NavRailItem
              key={item.view}
              label={item.label}
              icon={item.icon}
              isActive={viewMode === item.view}
              isHovered={hoveredNav === item.view}
              onHover={() => setHoveredNav(item.view)}
              onClick={() => {
                setViewMode(item.view);
                onCloseMenu?.();
              }}
            />
          ))}
        </div>
        <div className="w-full space-y-1 flex flex-col items-center">
          <NavRailItem
            label="Command Palette (⌘K)"
            icon={<CommandIcon className="w-[18px] h-[18px]" />}
            isActive={false}
            isHovered={hoveredNav === 'cmd'}
            onHover={() => setHoveredNav('cmd')}
            onClick={() => {
              props.onOpenCommandPalette();
              onCloseMenu?.();
            }}
          />
          <NavRailItem
            label="Settings"
            icon={<SettingsIcon className="w-[18px] h-[18px]" />}
            isActive={viewMode === 'settings'}
            isHovered={hoveredNav === 'settings'}
            onHover={() => setHoveredNav('settings')}
            onClick={() => {
              setViewMode('settings');
              onCloseMenu?.();
            }}
          />
          <Tooltip content={userName} side="right" sideOffset={10}>
            <button
              type="button"
              onClick={() => {
                props.onOpenProfile();
                onCloseMenu?.();
              }}
              aria-label={`Profile: ${userName}`}
              className="w-10 h-10 mt-2 rounded-lg bg-primary text-primary-foreground border border-border flex items-center justify-center font-semibold text-xs font-mono cursor-pointer hover:opacity-90 transition-all active:scale-95"
            >
              {userAvatar}
            </button>
          </Tooltip>
        </div>
      </div>

      <div className={`transition-all duration-250 ease-out overflow-hidden ${isHistoryPanelCollapsed ? 'w-0' : 'w-64'}`}>
        {!isHistoryPanelCollapsed && <HistoryPanel {...props} />}
      </div>
    </aside>
  );
};

interface ConfirmationModalProps {
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}
const ConfirmationModal: React.FC<ConfirmationModalProps> = ({ title, message, onConfirm, onCancel }) =>
  ReactDOM.createPortal(
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4" aria-modal="true" role="dialog">
      <div className="bg-card rounded-2xl p-6 shadow-2xl max-w-sm w-full border border-border">
        <h3 className="text-lg font-semibold text-card-foreground">{title}</h3>
        <p className="text-sm text-muted-foreground mt-2">{message}</p>
        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium bg-secondary hover:bg-secondary/80 text-secondary-foreground transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium bg-red-600 hover:bg-red-500 text-white transition-colors"
          >
            Delete
          </button>
        </div>
      </div>
    </div>,
    document.body
  );

interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactElement;
  side?: 'top' | 'bottom' | 'left' | 'right';
  sideOffset?: number;
}
export const Tooltip: React.FC<TooltipProps> = ({ content, children, side = 'top', sideOffset = 4 }) => {
  const triggerRef = useRef<HTMLElement>(null);
  const canHover = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;
  const show = () => {
    if (!triggerRef.current || !canHover()) return;
    window.dispatchEvent(
      new CustomEvent('show-tooltip', {
        bubbles: true,
        composed: true,
        detail: { content, triggerEl: triggerRef.current, side, sideOffset },
      })
    );
  };
  const hide = () => window.dispatchEvent(new CustomEvent('hide-tooltip', { bubbles: true, composed: true }));
  const handleClick = (e: React.MouseEvent) => {
    hide();
    if ((children.props as any).onClick) (children.props as any).onClick(e);
  };
  return React.cloneElement(children as React.ReactElement<any>, {
    ref: triggerRef,
    onMouseEnter: show,
    onMouseLeave: hide,
    onFocus: show,
    onBlur: hide,
    onClick: handleClick,
  });
};