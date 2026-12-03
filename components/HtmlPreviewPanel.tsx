import React, { useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { Monitor, Tablet, Smartphone, Download } from 'lucide-react';
import { CodeIcon } from './Icons';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from './ui/sheet';
import { Button } from './ui/button';
import { ButtonGroup } from './ui/button-group';
import { CopyButton } from './ui/animate-ui';

interface HtmlPreviewPanelProps {
  isOpen: boolean;
  onClose: () => void;
  htmlContent: string;
}

type ViewportSize = 'desktop' | 'tablet' | 'mobile';

const VIEWPORT_WIDTH: Record<ViewportSize, string> = {
  desktop: 'w-full',
  tablet: 'w-[768px] max-w-full',
  mobile: 'w-[390px] max-w-full',
};

export const HtmlPreviewPanel: React.FC<HtmlPreviewPanelProps> = ({
  isOpen,
  onClose,
  htmlContent,
}) => {
  const [viewport, setViewport] = useState<ViewportSize>('desktop');

  // Sanitize HTML strictly without permitting nested iframes; sandboxed without allow-same-origin
  const sanitizedHtml = useMemo(
    () =>
      DOMPurify.sanitize(htmlContent || '', {
        FORBID_TAGS: ['iframe', 'object', 'embed'],
      }),
    [htmlContent]
  );

  const handleDownloadHtml = () => {
    const blob = new Blob([sanitizedHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexus-preview.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Sheet
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent side="right" className="sm:max-w-3xl p-0 gap-0">
        <SheetHeader className="pr-12">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <SheetTitle className="flex items-center gap-2">
                <CodeIcon className="w-4 h-4 text-primary" />
                Sandboxed HTML Preview
              </SheetTitle>
              <SheetDescription>
                Isolated preview with script sandbox and responsive viewport testing.
              </SheetDescription>
            </div>
            <div className="flex items-center gap-1.5">
              <ButtonGroup aria-label="Preview viewport width">
                <Button
                  type="button"
                  size="icon-xs"
                  variant={viewport === 'desktop' ? 'secondary' : 'outline'}
                  onClick={() => setViewport('desktop')}
                  aria-label="Desktop viewport"
                >
                  <Monitor className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant={viewport === 'tablet' ? 'secondary' : 'outline'}
                  onClick={() => setViewport('tablet')}
                  aria-label="Tablet viewport"
                >
                  <Tablet className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant={viewport === 'mobile' ? 'secondary' : 'outline'}
                  onClick={() => setViewport('mobile')}
                  aria-label="Mobile viewport"
                >
                  <Smartphone className="size-3.5" />
                </Button>
              </ButtonGroup>

              <CopyButton content={htmlContent} variant="outline" size="icon-xs" />

              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                onClick={handleDownloadHtml}
                aria-label="Download HTML file"
              >
                <Download className="size-3.5" />
              </Button>
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 bg-muted/40 p-3 flex justify-center overflow-auto">
          <div
            className={`${VIEWPORT_WIDTH[viewport]} h-full bg-white rounded-lg border border-border shadow-sm overflow-hidden transition-[width] duration-200`}
          >
            <iframe
              srcDoc={sanitizedHtml}
              title="HTML Preview"
              className="w-full h-full border-none"
              sandbox="allow-scripts"
            />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};
