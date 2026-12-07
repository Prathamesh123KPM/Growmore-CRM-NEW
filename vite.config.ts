import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    define: {
      'process.env.APP_ENV': JSON.stringify(process.env.APP_ENV || process.env.VITE_APP_ENV || process.env.NODE_ENV || 'development'),
      'import.meta.env.APP_ENV': JSON.stringify(process.env.APP_ENV || process.env.VITE_APP_ENV || process.env.NODE_ENV || 'development'),
    },
    build: {
      target: 'esnext',
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('html2canvas')) return 'vendor-screenshot';
              if (id.includes('firebase')) {
                return 'vendor-firebase';
              }
              if (id.includes('recharts') || id.includes('d3-')) {
                return 'vendor-recharts';
              }
              if (id.includes('lucide-react')) {
                return 'vendor-icons';
              }
              return 'vendor-core';
            }
            if (id.includes('/pages/reports/')) {
              return 'crm-reports';
            }
            if (id.includes('/components/LeadsView')) {
              return 'crm-leads-view';
            }
            if (id.includes('/pages/leads/')) {
              return 'crm-leads-pages';
            }
            if (id.includes('/pages/conversations/')) {
              return 'crm-conversations';
            }
            if (id.includes('/pages/tasks/')) {
              return 'crm-tasks';
            }
            if (id.includes('/pages/bookings/')) {
              return 'crm-bookings';
            }
            if (id.includes('/pages/marketing/') || id.includes('/pages/automation/')) {
              return 'crm-marketing-automation';
            }
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâ€”file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      // Ignore runtime data files and logs to prevent infinite page reload loops.
      watch: process.env.DISABLE_HMR === 'true' ? null : {
        ignored: [
          '**/data/**',
          '**/data/leads.json',
          '**/data/routing_rules.json',
          '**/*.log',
          '**/.git/**',
          '**/dist/**'
        ]
      },
    },
  };
});
