import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Code2,
  Download,
  ExternalLink,
  Eye,
  Monitor,
  RotateCw,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { Button } from './ui/button';
import { ButtonGroup } from './ui/button-group';
import { CopyButton } from './ui/animate-ui';
import {
  ARTIFACT_SANDBOX,
  type Artifact,
  buildArtifactDocument,
  buildStandaloneWrapper,
} from '../services/artifacts';

type ViewportSize = 'desktop' | 'tablet' | 'mobile';
type Tab = 'preview' | 'code';

const VIEWPORT_WIDTH: Record<ViewportSize, string> = {
  desktop: 'w-full',
  tablet: 'w-[768px] max-w-full',
  mobile: 'w-[390px] max-w-full',
};

interface ArtifactPanelProps {
  /** Every artifact in the conversation, oldest first, for the switcher. */
  artifacts: Artifact[];
  activeId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'artifact';

export const ArtifactPanel: React.FC<ArtifactPanelProps> = ({ artifacts, activeId, onSelect, onClose }) => {
  const index = Math.max(0, artifacts.findIndex((a) => a.id === activeId));
  const artifact = artifacts[index];
  const [tab, setTab] = useState<Tab>('preview');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [reloadKey, setReloadKey] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [showErrors, setShowErrors] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const srcDoc = useMemo(
    () => (artifact ? buildArtifactDocument(artifact.code, artifact.kind, { captureErrors: true }) : ''),
    [artifact]
  );

  // New artifact or reload: clear the previous run's errors.
  useEffect(() => {
    setErrors([]);
    setShowErrors(false);
  }, [artifact?.id, reloadKey]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      // Only trust messages from this exact frame; the sandboxed origin is "null", so
      // origin checks alone can't tell artifacts apart from any other sandboxed page.
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data || data.__nexusArtifact !== true || data.type !== 'error' || typeof data.message !== 'string') return;
      setErrors((prev) => (prev.length >= 20 || prev.includes(data.message) ? prev : [...prev, data.message]));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!artifact) return null;

  const fileExt = artifact.kind === 'svg' ? 'svg' : 'html';

  const handleDownload = () => {
    const blob = new Blob([artifact.code], { type: artifact.kind === 'svg' ? 'image/svg+xml' : 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(artifact.title)}.${fileExt}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleOpenInNewTab = () => {
    const blob = new Blob([buildStandaloneWrapper(artifact)], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <section className="h-full w-full flex flex-col bg-background border-l border-border min-w-0" aria-label="Artifact">
      <header className="flex items-center gap-2 px-3 py-2 border-b border-border min-h-[52px]">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-foreground truncate" data-testid="artifact-title">{artifact.title}</h2>
          <p className="text-[11px] text-muted-foreground font-mono">
            {artifact.kind === 'svg' ? 'SVG' : 'HTML'} · {artifact.code.split('\n').length} lines
          </p>
        </div>

        {artifacts.length > 1 && (
          <div className="flex items-center gap-0.5 text-[11px] font-mono text-muted-foreground tabular-nums">
            <Button type="button" variant="ghost" size="icon-xs" disabled={index === 0} onClick={() => onSelect(artifacts[index - 1].id)} aria-label="Previous artifact">
              <ChevronLeft className="size-3.5" />
            </Button>
            <span data-testid="artifact-position">{index + 1} / {artifacts.length}</span>
            <Button type="button" variant="ghost" size="icon-xs" disabled={index === artifacts.length - 1} onClick={() => onSelect(artifacts[index + 1].id)} aria-label="Next artifact">
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        )}

        <ButtonGroup aria-label="Artifact view">
          <Button type="button" size="sm" variant={tab === 'preview' ? 'secondary' : 'outline'} onClick={() => setTab('preview')} aria-pressed={tab === 'preview'}>
            <Eye className="size-3.5" /> Preview
          </Button>
          <Button type="button" size="sm" variant={tab === 'code' ? 'secondary' : 'outline'} onClick={() => setTab('code')} aria-pressed={tab === 'code'}>
            <Code2 className="size-3.5" /> Code
          </Button>
        </ButtonGroup>

        <Button type="button" variant="ghost" size="icon-xs" onClick={onClose} aria-label="Close artifact">
          <X className="size-4" />
        </Button>
      </header>

      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border bg-muted/30">
        <div className="flex items-center gap-1">
          {tab === 'preview' && (
            <ButtonGroup aria-label="Preview width">
              <Button type="button" size="icon-xs" variant={viewport === 'desktop' ? 'secondary' : 'ghost'} onClick={() => setViewport('desktop')} aria-label="Desktop width">
                <Monitor className="size-3.5" />
              </Button>
              <Button type="button" size="icon-xs" variant={viewport === 'tablet' ? 'secondary' : 'ghost'} onClick={() => setViewport('tablet')} aria-label="Tablet width">
                <Tablet className="size-3.5" />
              </Button>
              <Button type="button" size="icon-xs" variant={viewport === 'mobile' ? 'secondary' : 'ghost'} onClick={() => setViewport('mobile')} aria-label="Phone width">
                <Smartphone className="size-3.5" />
              </Button>
            </ButtonGroup>
          )}
          {errors.length > 0 && (
            <button
              type="button"
              onClick={() => setShowErrors((v) => !v)}
              className="ml-1 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-red-600 dark:text-red-400 bg-red-500/10 hover:bg-red-500/15"
              aria-expanded={showErrors}
              data-testid="artifact-error-badge"
            >
              <AlertTriangle className="size-3" />
              {errors.length} error{errors.length === 1 ? '' : 's'}
            </button>
          )}
        </div>
        <div className="flex items-center gap-0.5">
          <Button type="button" variant="ghost" size="icon-xs" onClick={() => { setTab('preview'); setReloadKey((k) => k + 1); }} aria-label="Reload preview">
            <RotateCw className="size-3.5" />
          </Button>
          <CopyButton content={artifact.code} variant="ghost" size="icon-xs" />
          <Button type="button" variant="ghost" size="icon-xs" onClick={handleDownload} aria-label={`Download .${fileExt}`}>
            <Download className="size-3.5" />
          </Button>
          <Button type="button" variant="ghost" size="icon-xs" onClick={handleOpenInNewTab} aria-label="Open in new tab">
            <ExternalLink className="size-3.5" />
          </Button>
        </div>
      </div>

      {showErrors && errors.length > 0 && (
        <ul className="max-h-32 overflow-auto border-b border-border bg-red-500/5 px-3 py-2 space-y-1 text-[11px] font-mono text-red-700 dark:text-red-300" data-testid="artifact-errors">
          {errors.map((e, i) => <li key={i} className="break-words">{e}</li>)}
        </ul>
      )}

      <div className="relative flex-1 min-h-0">
        {/* Kept mounted while viewing code so switching tabs doesn't restart the artifact. */}
        {/* Desktop renders edge to edge; tablet/phone get a framed device look on a backdrop. */}
        <div className={`absolute inset-0 flex justify-center overflow-auto ${viewport === 'desktop' ? '' : 'bg-muted/40 p-3'} ${tab === 'preview' ? '' : 'invisible'}`}>
          <div className={`${VIEWPORT_WIDTH[viewport]} h-full bg-white overflow-hidden transition-[width] duration-200 ${viewport === 'desktop' ? '' : 'rounded-xl border border-border shadow-md'}`}>
            <iframe
              key={`${artifact.id}:${reloadKey}`}
              ref={iframeRef}
              srcDoc={srcDoc}
              title={artifact.title}
              className="w-full h-full border-none bg-white"
              sandbox={ARTIFACT_SANDBOX}
              data-testid="artifact-frame"
            />
          </div>
        </div>
        {tab === 'code' && (
          <div className="absolute inset-0 overflow-auto bg-[#0D0E12]">
            <SyntaxHighlighter
              language={artifact.kind === 'svg' ? 'markup' : 'html'}
              style={oneDark}
              showLineNumbers
              wrapLongLines
              customStyle={{ margin: 0, padding: '1rem', background: 'transparent', fontSize: '0.8125rem', lineHeight: '1.6', minHeight: '100%' }}
              codeTagProps={{ style: { fontFamily: "var(--font-mono), 'JetBrains Mono', monospace", background: 'transparent' } }}
            >
              {artifact.code}
            </SyntaxHighlighter>
          </div>
        )}
      </div>
    </section>
  );
};
