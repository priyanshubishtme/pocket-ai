import { billDate, reviewedFields, type Review } from '../shared/review'
import { labels } from './billFields'
import { emptyLine, emptyTax } from './reviewFields'

export function ReviewEditor({ fields, change }: { fields: Review; change: (next: Review) => void }) {
  function input(
    label: string,
    value: string,
    set: (s: string) => void,
    placeholder = 'Check original',
  ) {
    return (
      <label key={label}>
        {label}
        <input
          autoComplete="off"
          maxLength={160}
          placeholder={placeholder}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      </label>
    )
  }
  const { issues } = reviewedFields(fields)
  const head = { ...labels, rounding: 'Rounding (₹)', account: 'Account number', ifsc: 'IFSC' }
  return (
    <>
      <div className="localFields">
        {(Object.keys(head) as (keyof typeof head)[]).map((k) =>
          input(
            head[k],
            fields[k],
            (v) => change({ ...fields, [k]: v }),
            k === 'po' ? 'NONE if no PO' : k === 'date' || k === 'due' ? 'YYYY-MM-DD' : 'Check original',
          ),
        )}
      </div>
      <p className="reviewHelp">
        Use INR and plain numbers. Dates use YYYY-MM-DD or DD/MM/YYYY. Enter NONE only if there is no
        purchase order. Use 0 for no rounding.
      </p>
      {(billDate(fields.date) !== fields.date || billDate(fields.due) !== fields.due) && (
        <p>
          Dates will be saved as {billDate(fields.date) || '—'} (bill) and {billDate(fields.due) || '—'}{' '}
          (due).
        </p>
      )}
      <h3>Items</h3>
      {fields.lines.map((line, i) => (
        <div className="reviewRow" key={i}>
          <div className="localFields">
            {(Object.keys(emptyLine) as (keyof typeof line)[]).map((k) =>
              input(
                {
                  description: 'Description',
                  qty: 'Quantity',
                  rate: 'Unit price',
                  amount: 'Item amount',
                }[k],
                line[k],
                (v) =>
                  change({
                    ...fields,
                    lines: fields.lines.map((l, j) => (i === j ? { ...l, [k]: v } : l)),
                  }),
              ),
            )}
          </div>
          {fields.lines.length > 1 && (
            <button
              className="link"
              onClick={() => change({ ...fields, lines: fields.lines.filter((_, j) => j !== i) })}
            >
              Remove item {i + 1}
            </button>
          )}
        </div>
      ))}
      {fields.lines.length < 100 && (
        <button
          className="link"
          onClick={() => change({ ...fields, lines: [...fields.lines, { ...emptyLine }] })}
        >
          + Add item
        </button>
      )}
      <h3>GST breakdown</h3>
      {fields.taxes.map((t, i) => {
        const update = (patch: Partial<typeof t>) =>
          change({ ...fields, taxes: fields.taxes.map((a, j) => (j === i ? { ...a, ...patch } : a)) })
        return (
          <div className="reviewRow" key={i}>
            <div className="localFields">
              <label>
                GST type
                <select value={t.head} onChange={(e) => update({ head: e.target.value })}>
                  <option value="">Choose type</option>
                  {['IGST', 'CGST', 'SGST'].map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </label>
              {input('Rate (%)', t.rate, (v) => update({ rate: v }))}
              {input('Tax amount', t.amount, (v) => update({ amount: v }))}
            </div>
            {fields.taxes.length > 1 && (
              <button
                className="link"
                onClick={() => change({ ...fields, taxes: fields.taxes.filter((_, j) => j !== i) })}
              >
                Remove tax {i + 1}
              </button>
            )}
          </div>
        )
      })}
      {fields.taxes.length < 3 && (
        <button
          className="link"
          onClick={() => change({ ...fields, taxes: [...fields.taxes, { ...emptyTax }] })}
        >
          + Add tax
        </button>
      )}
      <p className="dateHint">
        {issues.length
          ? 'Complete for payment checks — ' + issues.join(', ') + '. You can save this bill on hold.'
          : 'Ready for records. Compare every item, tax and bank detail with the original before you continue.'}
      </p>
    </>
  )
}
