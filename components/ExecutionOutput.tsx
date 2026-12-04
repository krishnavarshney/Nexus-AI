import React from 'react';
import { TerminalIcon, TriangleAlert } from 'lucide-react';
import { CodeBlock, CodeBlockActions, CodeBlockContent, CodeBlockCopyButton, CodeBlockHeader, CodeBlockTitle } from './ui/code-block';

/** Terminal output of a Python run, in a shadcn Code Block; errors use the destructive variant. */
export const ExecutionOutput: React.FC<{ stdout: string; stderr: string; className?: string }> = ({ stdout, stderr, className }) => {
  const failed = Boolean(stderr);
  const text = [stdout, stderr].filter(Boolean).join(stdout && stderr ? '\n' : '') || '(No output)';
  return (
    <CodeBlock size="sm" variant={failed ? 'destructive' : 'default'} className={className} data-testid="execution-output">
      <CodeBlockHeader>
        <CodeBlockTitle>
          {failed ? <TriangleAlert /> : <TerminalIcon />}
          {failed ? 'Error' : 'Output'}
        </CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={text} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent wrap className="max-h-56">
        {text}
      </CodeBlockContent>
    </CodeBlock>
  );
};
