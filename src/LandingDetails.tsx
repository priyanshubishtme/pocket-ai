import {
  ArrowRight,
  Calculator,
  CopyCheck,
  Landmark,
  PackageCheck,
  Plus,
  ReceiptText,
} from 'lucide-react'
import './landing.css'

const features = [
  [
    PackageCheck,
    'Check quantities and prices',
    'Compare each item with your order. See if you were billed for extra units or charged more than the agreed price.',
  ],
  [
    Calculator,
    'Double-check GST and totals',
    'Vouch adds up the items and recalculates GST so you can see where the numbers differ.',
  ],
  [
    CopyCheck,
    'Avoid paying twice',
    'Spot the same bill sent twice or a payment already listed in the bank records you upload.',
  ],
  [
    Landmark,
    'Catch changed bank details',
    'If the account on a bill differs from your supplier records, Vouch blocks approval so you can call and check.',
  ],
] as const

export function Features() {
  return (
    <section id="features" className="landingBlock" tabIndex={-1} aria-labelledby="featureTitle">
      <div className="landingGrid">
        <div>
          <div className="eyebrow">Features</div>
          <h2 id="featureTitle">What Vouch checks for you</h2>
          <ul className="featureList">
            {features.map(([Icon, title, description]) => (
              <li key={title}>
                <span>
                  <Icon aria-hidden="true" />
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ul>
          <a href="#checks" className="detailLink">
            See all invoice checks <ArrowRight size={17} />
          </a>
        </div>
        <div className="billExample">
          <div className="billPaper">
            <div className="billLabel">
              <ReceiptText size={20} /> Sample bill <span>INV-2291</span>
            </div>
            <h3>Ordered 40, billed for 44?</h3>
            <dl>
              <div>
                <dt>Your order</dt>
                <dd>40 units</dd>
              </div>
              <div>
                <dt>Supplier’s bill</dt>
                <dd>44 units</dd>
              </div>
              <div>
                <dt>Price per unit</dt>
                <dd>₹2,480</dd>
              </div>
              <div className="extraCost">
                <dt>4 extra units</dt>
                <dd>₹9,920</dd>
              </div>
            </dl>
            <p>That’s ₹9,920 extra before GST. Vouch lets you approve just the 40 units you ordered.</p>
            <a href="#demo" className="primary">
              Try this example <ArrowRight />
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}

const questions = [
  [
    'Can I try Vouch without signing up?',
    'Yes. Choose “Try sample run” to see 30 example bills. You can check mistakes and try approving a bill without sharing your own files.',
  ],
  [
    'How do I upload my own spreadsheet?',
    'Sign up, download the four example CSV files, and replace the example rows. Upload the four files together. Use YYYY-MM-DD for bill, due and debit dates. For this pilot, use fictional data.',
  ],
  [
    'Can I use a photo of a bill?',
    'Yes. Sign up, choose “PDF or photo” and take a picture or select a JPG, PNG or PDF. If AI is pending, you can preview your file or try the sample PDF. With AI connected, you can read bills without spreadsheets. Payment checks need your order, supplier and bank records.',
  ],
  [
    'What if my supplier charged me too much?',
    'Compare the bill with your order. If only part of the bill matches, Vouch shows how much you can approve. You can also mark the bill for return and ask your supplier for a corrected copy.',
  ],
  [
    'Why can’t I approve a blocked bill?',
    'A blocked bill stays out of your payment list. Open “View evidence” to see why. For example, if the bank details changed, call the supplier on the number you already have before using any new details.',
  ],
  [
    'Does AI decide which bills to pay?',
    'No. When connected, AI reads the details on a bill. Vouch checks the numbers against your records. You decide what to approve. The demo reads the sample PDFs without using AI.',
  ],
  [
    'How can I share a flagged bill?',
    'Open Flag log, find the bill and choose Contact client. Review the draft before sending it in your email app. To download a report for several bills, filter the list and choose Share report.',
  ],
  [
    'Does Vouch pay my suppliers?',
    'No. Vouch creates a list of payments you approve. Download it as a CSV file and make payments through your bank. You can also download a ZIP with the original bills and your decisions.',
  ],
]

export function Questions() {
  return (
    <section id="faq" className="landingBlock" tabIndex={-1} aria-labelledby="faqTitle">
      <div className="landingGrid">
        <div>
          <div className="eyebrow">FAQ</div>
          <h2 id="faqTitle">Common questions</h2>
          <a href="#start" className="detailLink">
            Read the step-by-step guide <ArrowRight size={17} />
          </a>
        </div>
        <div className="answers">
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus aria-hidden="true" size={20} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
