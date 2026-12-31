# Vouch

**Where to start**

Open the sample payment run and compare an invoice with its purchase order and receipt. Resolve discrepancies before reviewer approval. The demo cannot transfer money. Use fictional supplier records.

[Try the live sample run](https://vouch-desk.onrender.com/#demo) · [Open the desk](https://vouch-desk.onrender.com/#desk) · [Download sample files](https://vouch-desk.onrender.com/sample.zip)

Vouch prepares supplier payment runs for an Indian accounts team. It checks invoices against purchase orders, receipt references, supplier records and debits. An authorised reviewer confirms the payee, amount and date. The application has no bank connection and cannot initiate a transfer.

## Run locally

Use Node 24 LTS and npm. The sample workflow needs no external services.

```sh
npm ci
npm run dev
```

Open [the development site](http://127.0.0.1:5188). The development API runs on port 3100. To test the production assets, run `npm run build` and then `npm start`. Open [the production preview](http://127.0.0.1:3180). Use one worker per database. By default the web process runs it.

## Walk through the sample run

1. Choose **Try sample run**. Alternatively, open **Open desk**, download the [sample ZIP](public/sample.zip) and drop it into the uploader. You can also select the unzipped folder. The sample reader extracts text from the bundled PDFs locally. All invoices and accounts are fictional.
2. Check the summary. Twelve of 30 invoices pass and 18 enter the queue. Passing makes an invoice eligible. A person still has to authorise the amount before export.
3. Open **INV-2291**. PO 4412 covers 40 units at ₹2,480. The invoice bills 44, an excess of ₹9,920 before tax. Choose **Approve 40 pcs** and confirm the date and ₹1,17,056, including ₹17,856 GST.
4. Review **INV-2292**. The printed GST is ₹7,600. The calculation is 18% of ₹47,500, or ₹8,550. Mark it for return. This records a decision without contacting the supplier.
5. Check **INV-2293**. The bank account differs from the supplier record. The callback checklist cannot unlock approval. Open **View evidence** to see the original document, confidence and source references.
6. In **Payment run**, check the passed invoices and confirm their amounts and date if desired. Download the bank CSV and audit ZIP. Review **Audit log** for decisions and threshold changes. **New run** archives the previous run. Use **Start a fresh demo session** to start over without the previous approval history.

| Other sample | Expected result |
| --- | --- |
| INV-2309 copy | Block the duplicate and identify the earlier file |
| INV-2295 | Review against the no-PO limit and named approver |
| INV-2296 | Review a 6% price increase with a 2% tolerance |
| INV-2297 | Hold for a missing receipt |
| INV-2298 | Block incorrect line arithmetic despite a correct final total |
| INV-2302 | Block a debit already recorded in the statement |
| INV-2304 | Block a total that differs by ₹1 |

## Bill photos and PDFs

[Try the free bill reader](https://vouch-desk.onrender.com/#reader) without an account or API key. After sign-up, the desk opens on **PDF or photo**. Select one bill per file or take a JPEG or PNG photo on a supported phone. The free reader keeps files local until the user explicitly saves a review. PDF.js reads embedded text. Scans and photos load a self-hosted Tesseract.js English OCR model on demand. The reader looks for printed labels and amounts, preserves date text and shows the full text for review. Check all fields before downloading the summary CSV. The summary does not create a run or replace invoices.csv. Limit each PDF to 12 pages and the whole batch to 20 MB. Use clear, upright printed bills. Handwriting, crowded layouts and poor lighting may lead to missing or incorrect fields.

**Try a sample PDF** loads the fictional bill into the same free reader. Choose **Read bill**, review it, sign in and choose **Use example records**. Confirm the values and select **Run all checks**. The example charges for 44 items against an order for 40. No money moves.

**Save to history** stores originals and reviewed details with a personal account. Bills without records are held. Choose **Continue review** from a saved run to correct values and add orders.csv, suppliers.csv and debits.csv. Confirm all item, GST, bank and bill fields before running checks. Enter dates as YYYY-MM-DD or DD/MM/YYYY, amounts in INR, and NONE for a missing purchase order. The bank CSV can contain only column headers when there are no debits.

The authenticated /api/review route validates files and fields, runs the same server verifier as spreadsheet imports and saves a new immutable run. It never calls an AI provider or writes to the shared OCR cache. Each revision preserves previous evidence, decisions and exports. Approved invoices are included in later duplicate checks.

For a local setup, copy [.env.example](.env.example) to the ignored .env file. To enable optional server extraction on Render later, create an [OpenAI project API key](https://platform.openai.com/api-keys) with API billing enabled, add it as the server-side `MODEL_KEY` environment variable on the web service and any separate worker, and redeploy. The built-in defaults are `MODEL_NAME=gpt-5.4-mini` and `MODEL_URL=https://api.openai.com/v1/chat/completions`. Never use a VITE_ prefix for secrets. The shared key funds extraction for registered users. Monitor provider usage and set project limits before opening access broadly.

Only the optional server workflow sends the bill to the AI provider. Vouch validates the returned structure and highlights missing and low-confidence fields. Check results against the original. Test with fictional bills before using a live provider. This workflow supports Indian INR invoices with a common GST rate. A bill without reference records can be read but cannot be approved. To check it for payment, include orders.csv, suppliers.csv and debits.csv with the bill in a new run. Up to 64 files and 20 MB per run.

## Spreadsheet accounts

Choose [Sign up](https://vouch-desk.onrender.com/#signup) and save your username and password. Passwords use salted scrypt. Sessions expire after 12 hours and sign-out revokes the spreadsheet session. There is no password reset or self-service deletion. This is a pilot for fictional data. Set a persistent SESSION_SECRET in production to preserve signed cookies across restarts.

Use the [four CSV examples](public/spreadsheets.zip). Each row in invoices.csv represents a single item bill with one IGST line. Keep leading zeros, use decimal INR amounts, and enter bill, due and debit dates as YYYY-MM-DD. The limit is 63 bills and 2 MB across the four CSVs. CSV imports do not call a model. The example has two bills, including a quantity mismatch.

Filter the Flag log by supplier, issue, decision or due date. Contact client opens a single-bill preview. Share report uses the displayed selection, with separate summaries for approved payments and for the run. Download, copy or open a draft locally. Long email drafts require attaching the downloaded report manually. Vouch cannot verify message delivery. History lists earlier runs and Audit log shows recorded events for the selected run.

## Private desks and imports

Copy `.env.example` to `.env` or use a managed secret store. Never commit credentials. Configure a high-entropy `SESSION_SECRET` and one random access key per reviewer in `DESKS_JSON`. Generate each secret separately with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. The desk identifier groups reviewers with shared access. The first reviewer to start a desk becomes its no-PO approver. Enter the key through **Open desk → Sign in**. This is a pilot access system. Use an identity provider and managed roles before handling real supplier data.

The private workflow requires `MODEL_URL`, `MODEL_NAME` and `MODEL_KEY`. Use an HTTPS chat completions endpoint supporting inline PDF files, image URLs with base64 data and strict JSON Schema. The server sends invoice bytes to that provider. Reference CSV files stay in the application. A schema violation rejects the batch. A null or confidence below 0.85 holds the invoice. Model-supplied confidence and page/block references are uncalibrated. The demo accepts only the original sample files and makes no model calls.

Select one invoice per PDF, JPG or PNG and include all three UTF-8 reference files. Use at most 64 files and 20 MB uncompressed, with up to 10,000 records per CSV. Keep identifiers as text to preserve leading zeroes. Use plain decimal INR amounts and ISO dates.

| File | Headers |
| --- | --- |
| orders.csv | gstin,po,description,open,rate,receipt |
| suppliers.csv | gstin,vendor,account,ifsc,phone |
| debits.csv | gstin,number,total,date |

A blank receipt means the goods are unconfirmed. Supply up-to-date open quantities and a trusted vendor register for every batch. Use headers only for an empty debit list. Matching uses GSTIN, PO number and item description. Invoice numbers identify debits within a supplier. A single GST rate across all lines, with IGST or equal CGST and SGST, is supported. Mixed rates, discounts, multiple invoices in one file and foreign currencies are outside this workflow.

## Deploy

The [Render Blueprint](render.yaml) runs a free web service with an embedded worker for the demo. The service may need to wake up after inactivity. Connect the repository to Render and supply a pooled Neon PostgreSQL URL with TLS as `DATABASE_URL`. Use PostgreSQL 14 or newer. Initialisation creates the event, document, reading, account and session tables, an append-only trigger function and triggers, so the database role needs schema creation privileges. The web process serves the Vite build and Fastify API. Check `/api/health` and run the sample after deployment.

- The public demo works with PostgreSQL alone. For private desks, configure `SESSION_SECRET`, `DESKS_JSON` and `MODEL_KEY` on the web service. The blueprint sets the OpenAI endpoint and model. Keep all keys in Render's environment settings. Never give the model key to a reviewer or put it in a client-side variable. Use the individual reviewer key to sign in.
- For a separate ingestion process, set `EXTERNAL_WORKER=true` on the web service and run a single background worker with `npm run worker` using the same database, storage and model settings. The CI smoke test exercises this mode.
- Original files default to database storage. For S3-compatible storage set the same bucket, endpoint, region and credentials on both processes before the first upload. Use a private bucket supporting conditional writes. Changing storage later requires migrating existing objects.
- Local runs default to SQLite under `.data/`. Files are stored by SHA-256, read back with integrity checks and cached after successful extraction. A unique desk revision prevents two decisions at the same version. The audit ZIP contains originals and `audit.json` with all run events. Payment and computed amounts are in paise. Extracted amounts are in rupees.
- The exported CSV uses Payee, Account, IFSC, AmountINR, Date and Invoice. Check the receiving bank's layout before use. No bank-specific compatibility is claimed. Repeated exports include all previously approved rows in that run.
- Before a live pilot, validate provider results on labelled scans, review access controls, configure backups and retention, and verify the receiving bank format. The demo does not implement a monitored mailbox, ERP writes, a multi-client switcher, rule proposals or a measured two-provider benchmark.

## Verification

```sh
npm test
npm run build
npm audit
```

Run `node tests/live.mjs` to verify the public demo or `node tests/live.mjs --zip` to re-upload the published ZIP. Set `VOUCH_LIVE_TEST=true` when running Vitest to exercise the React review controls against the live API. Each test starts a fresh anonymous session with fictional data.

Run `npm run seed` to regenerate the fictional sample ZIP. Tests cover the sample PDFs, every verifier rule, the model contract with a mock provider, UI interactions, stale writes, prior runs, session isolation and export contents. For a production smoke test, point `TEST_DATABASE_URL` at a disposable PostgreSQL database and run `node tests/smoke.mjs` after building. This starts the web and worker processes separately, imports the ZIP and checks both exports. CI repeats these checks on Linux.

## License

The [MIT license](LICENSE) covers original source code by Priyanshu Bisht. It excludes artwork, fonts, media, datasets, model files and third-party code. Those materials retain their respective terms.
