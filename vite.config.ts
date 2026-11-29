import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => {
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react()],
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
          '@radix-ui/react-context-menu',
          '@radix-ui/react-dropdown-menu',
        ],
      },
      resolve: {
        dedupe: ['react', 'react-dom'],
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
