import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import { zipSync, strToU8 } from 'fflate'
import { writeFile } from 'node:fs/promises'
import { exampleBatch } from './fixtures'

const batch = exampleBatch()
const files: Record<string, Uint8Array> = {}
for (const [i, { reading: r, source }] of batch.entries.entries()) {
  const doc = await PDFDocument.create()
  const fixed = new Date('2026-12-24T04:30:00Z')
  doc.setCreationDate(fixed)
  doc.setModificationDate(fixed)
  const p = doc.addPage([595, 842])
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const ink = rgb(0.07, 0.15, 0.3),
    blue = rgb(0.14, 0.36, 0.79)
  function text(str: string, x: number, y: number, size = 12, heading = false) {
    p.drawText(str, { x, y, size, font: heading ? bold : undefined, color: heading ? blue : ink })
  }
  text('TAX INVOICE', 46, 780, 24, true)
  text(i === 15 ? 'DUPLICATE COPY' : 'ORIGINAL', 425, 782, 11)
  const { lines, taxes, account, ifsc, total, rounding, ...info } = r
  let y = 724
  function section(title: string, fields: Record<string, { v: unknown }>) {
    p.drawRectangle({ x: 44, y: y - 6, width: 508, height: 25, color: rgb(0.92, 0.96, 1) })
    text(title, 53, y + 2, 11, true)
    y -= 26
    for (const [k, v] of Object.entries(fields)) {
      text(k.toUpperCase() + ' | ' + v.v, 54, y)
      y -= 23
    }
    y -= 20
  }
  section('01    SUPPLIER & ORDER', info)
  section('02    ITEMS   /   INR', lines[0])
  section('03    TAX   /   INR', taxes[0])
  section('04    PAYABLE   /   INR', { total, rounding })
  section('05    BANK DETAILS', { account, ifsc })
  text('Sample document for Vouch     /     Fictional account details     /     Page 1', 46, 36, 10)
  files[String(i + 1).padStart(2, '0') + '-' + source.name] = await doc.save()
}
for (const [name, rows] of Object.entries(batch.records)) {
  const csv = [
    Object.keys(rows[0]).join(','),
    ...rows.map((row) =>
      Object.values(row)
        .map((v) => JSON.stringify(v))
        .join(','),
    ),
  ].join('\n')
  files[name + '.csv'] = strToU8(csv)
}
await writeFile('public/sample.zip', zipSync(files))
