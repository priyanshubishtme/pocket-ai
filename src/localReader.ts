import type { Worker as OCRWorker } from 'tesseract.js'
import type { PDFPageProxy } from 'pdfjs-dist'

const assets = '/reader/'
const maxEdge = 2500
const maxPages = 12
type Progress = (status: string) => void

// Compare baselines so PDF text runs in adjacent columns stay on the same line.
async function pageText(page: PDFPageProxy) {
  const { items } = await page.getTextContent()
  let text = '',
    lastY: number | undefined
  for (const item of items) {
    if (!('str' in item) || !item.str.trim()) continue
    const y = item.transform[5]
    text +=
      (lastY !== undefined && Math.abs(y - lastY) > Math.max(2, item.height * 0.45) ? '\n' : ' ') +
      item.str.trim()
    lastY = y
  }
  return text.trim()
}
function canvas(width: number, height: number) {
  const el = document.createElement('canvas')
  el.width = Math.max(1, Math.ceil(width))
  el.height = Math.max(1, Math.ceil(height))
  return el
}
async function photo(file: File) {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(2, maxEdge / Math.max(bitmap.width, bitmap.height))
    const el = canvas(bitmap.width * scale, bitmap.height * scale)
    const ctx = el.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, el.width, el.height)
    ctx.drawImage(bitmap, 0, 0, el.width, el.height)
    return el
  } finally {
    bitmap.close()
  }
}

export async function readDocument(file: File, progress: Progress, signal: AbortSignal) {
  let worker: OCRWorker | undefined
  let scanned = false
  let status = ''
  async function recognize(el: HTMLCanvasElement) {
    scanned = true
    try {
      signal.throwIfAborted()
      if (!worker) {
        progress('Loading the English reader…')
        const { createWorker, OEM } = await import('tesseract.js')
        worker = await new Promise<OCRWorker>((resolve, reject) => {
          const timer = setTimeout(
            () => reject(new Error('Reader download timed out. Please retry.')),
            90000,
          )
          createWorker('eng', OEM.LSTM_ONLY, {
            workerPath: assets + 'worker.min.js',
            corePath: assets,
            langPath: assets,
            workerBlobURL: false,
            errorHandler: reject,
            logger: (e) => {
              if (e.status === 'recognizing text' && !signal.aborted)
                progress(status + ' · ' + Math.round(e.progress * 100) + '%')
            },
          }).then(
            (w) => {
              clearTimeout(timer)
              if (signal.aborted) void w.terminate()
              resolve(w)
            },
            (e) => {
              clearTimeout(timer)
              reject(e)
            },
          )
        })
      }
      signal.throwIfAborted()
      progress(status)
      const result = await Promise.race([
        worker.recognize(el, { rotateAuto: true }),
        new Promise<never>((_, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
        ),
      ])
      return result.data.text.trim()
    } finally {
      el.width = el.height = 0
    }
  }
  const stop = () => {
    void worker?.terminate()
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    const pages: string[] = []
    if (/\.pdf$/i.test(file.name)) {
      progress('Opening PDF…')
      const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs')
      pdf.GlobalWorkerOptions.workerSrc = assets + 'pdf.worker.min.mjs'
      const task = pdf.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        standardFontDataUrl: assets + 'standard_fonts/',
        wasmUrl: assets + 'wasm/',
        cMapUrl: assets + 'cmaps/',
        cMapPacked: true,
        maxImageSize: 32000000,
      })
      try {
        const doc = await task.promise
        if (doc.numPages > maxPages) throw new RangeError('Please split PDFs longer than 12 pages.')
        for (let n = 1; n <= doc.numPages; n++) {
          signal.throwIfAborted()
          status = 'Reading page ' + n + ' of ' + doc.numPages
          progress(status)
          const page = await doc.getPage(n)
          let text = await pageText(page)
          if (text.replace(/\s/g, '').length < 35 || !/[0-9]/.test(text)) {
            const base = page.getViewport({ scale: 1 })
            const viewport = page.getViewport({
              scale: Math.min(3, maxEdge / Math.max(base.width, base.height)),
            })
            const el = canvas(viewport.width, viewport.height)
            await page.render({ canvas: el, viewport }).promise
            const scannedText = await recognize(el)
            if (scannedText.length > text.length) text = scannedText
          }
          pages.push(text)
          page.cleanup()
        }
      } finally {
        await task.destroy()
      }
    } else {
      status = 'Reading photo'
      pages.push(await recognize(await photo(file)))
    }
    const text = pages.join('\n\n').trim()
    if (!text) throw new Error('No readable text.')
    return { text, scanned, pages: pages.length }
  } finally {
    signal.removeEventListener('abort', stop)
    stop()
  }
}
