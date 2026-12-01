import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  const PORT = parseInt(env.VITE_PORT || '3000', 10);
  const BACKEND_URL = env.VITE_BACKEND_URL || 'http://localhost:5555';

  return {
    plugins: [react()],
    assetsInclude: ['**/*.PNG'],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: PORT,
      host: '0.0.0.0',
      proxy: {
        '/api': {
          target: BACKEND_URL,
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on('error', (err, _req, res) => {
              if (res && !res.headersSent && typeof res.writeHead === 'function') {
                res.writeHead(502, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Backend server unavailable', message: err.message }));
              }
            });
          },
        },
        '/ws': {
          target: BACKEND_URL,
          ws: true,
          configure: (proxy) => {
            proxy.on('error', () => {
              // Gracefully handle websocket proxy error when backend is offline
            });
          },
        },
        '/socket.io': {
          target: BACKEND_URL,
          ws: true,
          configure: (proxy) => {
            proxy.on('error', () => {
              // Gracefully handle socket.io proxy error when backend is offline
            });
          },
        },
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: mode === 'development',
    },
  };
});
