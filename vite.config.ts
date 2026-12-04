import path from 'path';
import fs from 'fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';


// Self-host the Pyodide core runtime (Python in WebAssembly) at /pyodide/ so code execution
// works without a third-party CDN. Only optional packages (numpy, pandas...) come from the CDN.
const PYODIDE_FILES = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];
const PYODIDE_MIME: Record<string, string> = {
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.zip': 'application/zip',
  '.json': 'application/json',
};

function pyodideRuntime(): Plugin {
  const srcDir = path.resolve(__dirname, 'node_modules/pyodide');
  let outDir = 'dist';
  return {
    name: 'nexus-pyodide-runtime',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use('/pyodide/', (req, res, next) => {
        const file = (req.url || '').split('?')[0].replace(/^\//, '');
        if (!PYODIDE_FILES.includes(file)) return next();
        res.setHeader('Content-Type', PYODIDE_MIME[path.extname(file)] || 'application/octet-stream');
        fs.createReadStream(path.join(srcDir, file)).pipe(res);
      });
    },
    closeBundle() {
      const dest = path.join(outDir, 'pyodide');
      fs.mkdirSync(dest, { recursive: true });
      for (const file of PYODIDE_FILES) fs.copyFileSync(path.join(srcDir, file), path.join(dest, file));
    },
  };
}

export default defineConfig(() => {
  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [react(), tailwindcss(), pyodideRuntime()],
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
