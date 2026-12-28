import { viteStaticCopy } from 'vite-plugin-static-copy'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        {
          src: [
            'node_modules/tesseract.js/dist/worker.min.js',
            'node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt',
            'node_modules/tesseract.js-core/*-lstm.wasm.js',
            'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
            'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
          ],
          dest: 'reader',
          rename: { stripBase: true },
        },
        {
          src: [
            'node_modules/pdfjs-dist/standard_fonts',
            'node_modules/pdfjs-dist/wasm',
            'node_modules/pdfjs-dist/cmaps',
          ],
          dest: 'reader',
          rename: { stripBase: 2 },
        },
        ...['pdfjs-dist', 'tesseract.js-core', 'tesseract.js'].map((pkg) => ({
          src: 'node_modules/' + pkg + '/LICENSE*',
          dest: 'reader/licenses/' + pkg,
          rename: { stripBase: true as const },
        })),
      ],
    }),
  ],
  server: { host: '127.0.0.1', port: 5188, proxy: { '/api': 'http://127.0.0.1:3100' } },
})
