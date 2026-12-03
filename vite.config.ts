import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(() => {
  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [react(), tailwindcss()],
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'framer-motion',
        'lucide-react',
        'react-markdown',
        'remark-gfm',
        'rehype-highlight',
        'react-syntax-highlighter',
        'recharts',
        'd3-hierarchy',
        'd3-shape',
        'dompurify',
        'gpt-tokenizer',
        'border-beam',
        'thinking-orbs',
        'cmdk',
        'sonner',
        'class-variance-authority',
        '@radix-ui/react-slot',
        '@radix-ui/react-context-menu',
        '@radix-ui/react-dropdown-menu',
        '@radix-ui/react-dialog',
        '@radix-ui/react-alert-dialog',
        '@radix-ui/react-tooltip',
        '@radix-ui/react-popover',
        '@radix-ui/react-tabs',
        '@radix-ui/react-switch',
        '@radix-ui/react-slider',
        '@radix-ui/react-separator',
        '@radix-ui/react-scroll-area',
        '@radix-ui/react-avatar',
        '@radix-ui/react-label',
        '@radix-ui/react-progress',
        '@radix-ui/react-collapsible',
      ],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});
