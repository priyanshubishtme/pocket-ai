export const checks = [
  [
    'Line amounts',
    'Multiply each quantity by the unit rate and compare it with the printed line amount.',
  ],
  ['GST split', 'Recalculate each tax amount from the item values and check the split.'],
  ['Invoice total', 'Add the items, taxes and rounding. Even a ₹1 difference blocks approval.'],
  ['Open quantity', 'Compare billed quantities with what remains on the purchase order.'],
  ['Unit price', 'Flag rates above the order price and the agreed tolerance.'],
  ['Duplicate invoice', 'Compare supplier GSTIN, invoice number and total with earlier invoices.'],
  ['Goods receipt', 'Hold items until there is a receipt for the order line.'],
  ['Supplier bank details', 'Block a change to the supplier name, account number or IFSC.'],
]

type Guide = {
  slug: string
  title: string
  intro: string
  sections: string[][]
}
export const guides: Guide[] = [
  {
    slug: 'start',
    title: 'Getting started',
    intro:
      'Follow one supplier invoice from the review queue to a payment file using the fictional records in the sample run.',
    sections: [
      [
        'Open the sample desk',
        'Choose “Try sample run” to load 30 invoices. Twelve pass the checks. The other 18 appear in the review queue. If you’ve tried it before, choose “New run” and then “Start a fresh demo session” to start over.',
      ],
      [
        'Find the extra units',
        'Open INV-2291 from Sharma Industrial Supplies. The supplier billed 44 pieces at ₹2,480 each, but purchase order 4412 covers 40. The four extra pieces add ₹9,920 before tax. Select “View evidence” to compare the original with the extracted figures.',
      ],
      [
        'Approve the matched amount',
        'Choose “Approve 40 pcs” and check the payment date. The 40 pieces cost ₹99,200, plus ₹17,856 in GST. Confirm ₹1,17,056 to add that amount to the payment run.',
      ],
      [
        'Check the result',
        'Open “Payment run” to see the approved amount. Download the bank CSV and audit pack, or open “Audit log” to see who approved it and when. No money moves during this exercise.',
      ],
    ],
  },
  {
    slug: 'files',
    title: 'Files and templates',
    intro:
      'Open “Read a bill” to try your own files for free. Sign up to import spreadsheets. The public demo uses fictional sample files.',
    sections: [
      [
        'PDF or photo',
        'Choose one bill per PDF, JPG or PNG. On phones, tap “Take a photo” and keep the full bill in view. The free reader handles up to 12 pages per PDF. Choose “Read bill”, check the details against the original and download a summary CSV. It works best on printed English bills. Confirm dates as YYYY-MM-DD or DD/MM/YYYY. Vouch treats the first number in 05/06/2026 as the day and saves 5 June.',
      ],
      [
        'Check a bill for payment',
        'Check each item, GST line, total and bank detail. Sign in, then choose “Save to history” to keep bills on hold. To run every check, add orders.csv, suppliers.csv and debits.csv together and choose “Run all checks”. You can also open a saved run in History and select “Continue review”. This creates a new run and preserves the original.',
      ],
      [
        'Spreadsheets',
        'Download the four CSV examples. Put one bill per row in invoices.csv with one item and one IGST line. Keep account numbers as text. Use YYYY-MM-DD for the bill date, due date and bank debit date. Upload all four CSVs together, up to 63 bills and 2 MB. Use fictional records in this pilot.',
      ],
      [
        'orders.csv',
        'List one open order line per row. Use the item description shown on the invoice. Enter the remaining quantity in open and the receipt reference in receipt. Leave receipt blank when delivery has not been confirmed.',
        'gstin,po,description,open,rate,receipt',
      ],
      [
        'suppliers.csv',
        'Use your verified supplier register. Keep accounts and identifiers as text so leading zeroes survive the export. Include a contact number already on file.',
        'gstin,vendor,account,ifsc,phone',
      ],
      [
        'debits.csv',
        'Include recorded debits with the supplier’s GSTIN and invoice number. Use dates such as 2026-12-24. If there are no debits, include just the header row.',
        'gstin,number,total,date',
      ],
      [
        'Before you upload',
        'Use UTF-8 CSVs, plain INR amounts and one common GST rate across the invoice. Keep the batch within 64 files and 20 MB uncompressed, with at most 10,000 rows per CSV. The free reader and spreadsheet imports work without a provider.',
      ],
    ],
  },
  {
    slug: 'checks',
    title: 'Verification checks',
    intro:
      'Vouch runs eight checks on each readable invoice. It also compares the supplier and invoice number with recorded bank debits to catch earlier payments.',
    sections: checks,
  },
  {
    slug: 'exceptions',
    title: 'Reviewing exceptions',
    intro:
      'Filter the queue by outcome, then open an invoice to see the values that disagree. On desktop, use the up and down arrow keys to move between invoices.',
    sections: [
      [
        'Pass',
        'The invoice is eligible for the payment run. Select “Review passed invoices” in the Payment run tab to check the payees and date before confirming the batch.',
      ],
      [
        'Review',
        'Compare the printed values with the order or recalculation. If the amount is eligible, you can approve it individually. For INV-2292, the invoice shows ₹7,600 GST while 18% of ₹47,500 is ₹8,550. Mark it for return and contact the supplier separately.',
      ],
      [
        'Hold',
        'Obtain the missing evidence. For INV-2297, ask receiving for proof of delivery and add the receipt reference to orders.csv. For an unreadable field, request a clear scan. Start a new run with the updated files.',
      ],
      [
        'Block',
        'A blocked invoice cannot be approved. For INV-2293, the bank details differ from the supplier register. Check the callback list and contact the supplier using the number already on file. A checked box never clears a block.',
      ],
    ],
  },
  {
    slug: 'exports',
    title: 'Payments and exports',
    intro:
      'The payment run gathers the amounts you approve. Vouch prepares two downloads and leaves transfers to your bank.',
    sections: [
      [
        'Find an earlier run',
        'Open History to compare import times, flag counts and approvals. Open a run to see its Audit log. Times are shown in India Standard Time. Payment dates are chosen at approval and can differ from the invoice due date.',
      ],
      [
        'Share a report',
        'Choose Share report in Flag log for filtered bills, Payment run for approvals or Audit log for the whole bill list. Contact client prepares a single-bill draft. Check the recipient before sending. A downloaded report is separate from the full audit pack.',
      ],
      [
        'Confirm the run',
        'Check each payee, account ending, amount and payment date. Confirm passed invoices together or approve an eligible exception individually. Approval is final for this run.',
      ],
      [
        'Download the bank CSV',
        'Open “Payment run” and choose “Bank CSV” after at least one approval. Each export includes all approved rows for this run, including earlier downloads. Check the column order against your bank’s format before using the file.',
        'Payee,Account,IFSC,AmountINR,Date,Invoice',
      ],
      [
        'Keep the audit pack',
        'Select “Audit pack” from Payment run or Audit log. The ZIP contains the original files and audit.json with checks, document hashes, reviewer decisions and dates. Payment amounts in the log use paise. The CSV uses rupees.',
      ],
      [
        'Reopen a previous run',
        'Use the run selector to view an archived run and download its files. Starting a new run locks the earlier decisions. Previously approved invoices with the same GSTIN, number and total are flagged as duplicates.',
      ],
    ],
  },
  {
    slug: 'data',
    title: 'Data and privacy',
    intro:
      'Understand what the sample desk stores, how private documents are processed and who can see your files.',
    sections: [
      [
        'Using the free bill reader',
        'Your browser reads files locally when you see “Free on this device”. Downloading the summary keeps files local. “Save to history” and “Run all checks” send the originals, reviewed values and selected records to your Vouch account. They stay available after sign-out. The free reader never sends your bills to an AI provider.',
      ],
      [
        'Using the public demo',
        'Use only the supplied fictional records. The demo reads text from the sample PDFs on the server without calling an AI provider. A session cookie connects your browser to its sample run.',
      ],
      [
        'Using a personal account',
        'Sign up with a username and password to keep your runs between visits. Submitted files, decisions and records stay on the server after sign-out. This pilot has no password reset or self-service deletion. Use fictional records.',
      ],
      [
        'Using a private desk',
        'Reviewers assigned to the same desk share its runs and records. Keep your access key private and sign out on shared devices. Check with your administrator before uploading supplier or bank information.',
      ],
      [
        'Files submitted for a payment run',
        'Vouch stores original documents, extracted fields and reference records. When you submit a new bill for AI extraction, the configured AI provider receives the invoice file to extract fields. The three CSVs stay in the application. Vouch can reuse a saved reading for identical files.',
      ],
      [
        'What stays on record',
        'The audit log retains decisions, payment amounts, reviewer names, dates and threshold changes. Starting a new run or signing out does not delete earlier records. Ask the desk administrator about retention before using real data. Protect the downloaded CSV and audit ZIP as you would the original files.',
      ],
    ],
  },
]
