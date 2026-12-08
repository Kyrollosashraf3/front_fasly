import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Checkbox, Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { formatDate, formatDateTime, qtyWithUnit } from '../../lib/format'
import {
  useInvIssueActions,
  useInvIssues,
  useInvItems,
  useTeacherOptions,
} from './useInventory'

const newLine = (item) => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  itemId: item ? String(item.id) : '',
  qty: '',
  returnable: undefined,
  requestLineId: undefined,
})

/** «تسليم» — hand items to a servant, optionally from an approved request. */
export default function InventoryIssue({ initialRequest, onDone }) {
  const toast = useToast()
  const teacherOptions = useTeacherOptions()
  const items = useInvItems({})
  const issues = useInvIssues({})
  const { pending, create, void: voidIssue } = useInvIssueActions()

  const itemById = new Map((items.data || []).map((item) => [item.id, item]))

  const [recipient, setRecipient] = useState('')
  const [lines, setLines] = useState(() => {
    if (!initialRequest) return [newLine()]
    const preset = initialRequest.lines
      .filter((line) => (line.qtyApproved ?? 0) - line.qtyIssued > 0)
      .map((line) => ({
        key: `req-${line.lineId}`,
        itemId: String(line.itemId),
        qty: String((line.qtyApproved ?? 0) - line.qtyIssued),
        returnable: undefined,
        requestLineId: line.lineId,
      }))
    return preset.length ? preset : [newLine()]
  })
  const [expectedReturnDate, setExpectedReturnDate] = useState('')
  const [note, setNote] = useState('')
  const [voiding, setVoiding] = useState(null)
  const [voidReason, setVoidReason] = useState('')

  const setLine = (key, patch) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)))
  const addLine = () => setLines((current) => [...current, newLine()])
  const removeLine = (key) =>
    setLines((current) => (current.length > 1 ? current.filter((line) => line.key !== key) : current))

  const maxFor = (line) => {
    const item = itemById.get(Number(line.itemId))
    if (!item) return null
    if (line.requestLineId && initialRequest) {
      const requestLine = initialRequest.lines.find((row) => row.lineId === line.requestLineId)
      const remaining = (requestLine?.qtyApproved ?? 0) - (requestLine?.qtyIssued ?? 0)
      return Math.max(0, Math.min(remaining, item.qtyOnHand))
    }
    return item.available
  }

  const submit = async () => {
    if (!recipient) return toast.error('اختار المستلم.')
    const valid = lines.filter((line) => line.itemId && Number(line.qty) > 0)
    if (!valid.length) return toast.error('ضيف صنف وكمية.')
    if (new Set(valid.map((line) => line.itemId)).size !== valid.length) {
      return toast.error('مفيش صنف مكرر في نفس التسليم.')
    }
    try {
      await create({
        issuedToPersonId: Number(recipient),
        requestId: initialRequest?.id,
        expectedReturnDate: expectedReturnDate || undefined,
        note: note.trim() || undefined,
        lines: valid.map((line) => {
          const item = itemById.get(Number(line.itemId))
          return {
            itemId: Number(line.itemId),
            qty: Number(line.qty),
            isReturnable: line.returnable ?? item?.isReturnable ?? true,
            requestLineId: line.requestLineId,
          }
        }),
      })
      toast.success('التسليم اتسجل')
      items.refetch()
      issues.refetch()
      if (onDone) onDone()
      else {
        setLines([newLine()])
        setNote('')
        setExpectedReturnDate('')
      }
    } catch (err) {
      // 409 names the line whose stock is short.
      toast.error(err)
    }
  }

  const doVoid = async () => {
    if (!voidReason.trim()) return toast.error('سبب الإلغاء مطلوب.')
    try {
      await voidIssue(voiding.id, voidReason.trim())
      toast.success('التسليم اتلغى')
      setVoiding(null)
      setVoidReason('')
      items.refetch()
      issues.refetch()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div className="inv-stack">
      <section className="inv-panel">
        <div className="inv-panel__head">
          <h3>تسليم جديد</h3>
          {initialRequest && (
            <Badge kind="gold">
              من الطلب بتاع {initialRequest.requestedByName || '—'}
            </Badge>
          )}
        </div>

        <div className="inv-form">
          <Field label="المستلم" required hint="ممكن يكون غير صاحب الطلب">
            <SearchSelect
              value={recipient}
              onChange={setRecipient}
              options={teacherOptions}
              placeholder="اختار الخادم المستلم"
            />
          </Field>

          <div className="inv-issue-lines">
            {lines.map((line) => {
              const item = itemById.get(Number(line.itemId))
              const max = maxFor(line)
              const returnable = line.returnable ?? item?.isReturnable ?? true
              return (
                <div className="inv-issue-line" key={line.key}>
                  <Select
                    value={line.itemId}
                    onChange={(event) => {
                      const nextItem = itemById.get(Number(event.target.value))
                      setLine(line.key, {
                        itemId: event.target.value,
                        returnable: nextItem ? nextItem.isReturnable : undefined,
                      })
                    }}
                    aria-label="الصنف"
                    searchable
                    searchPlaceholder="ابحث عن صنف..."
                  >
                    <option value="">اختار الصنف</option>
                    {(items.data || []).map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name} ({option.unit})
                      </option>
                    ))}
                  </Select>

                  <Input
                    type="number"
                    min={1}
                    max={max ?? undefined}
                    value={line.qty}
                    onChange={(event) => setLine(line.key, { qty: event.target.value })}
                    aria-label="الكمية"
                    placeholder="الكمية"
                    style={{ maxWidth: 110 }}
                  />

                  <Checkbox
                    label="هيرجع"
                    checked={returnable}
                    onChange={(event) => setLine(line.key, { returnable: event.target.checked })}
                  />

                  <div className="muted small inv-issue-line__max">
                    {max != null ? (
                      <>
                        المتاح <span dir="ltr">{max}</span>
                      </>
                    ) : (
                      'اختار الصنف'
                    )}
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => removeLine(line.key)}
                    disabled={lines.length === 1}
                  >
                    حذف
                  </Button>
                </div>
              )
            })}
          </div>

          <Button variant="secondary" size="sm" onClick={addLine}>
            + سطر تاني
          </Button>

          <div className="inv-form__row">
            <Field label="ميعاد الرجوع المتوقع" hint="اختياري">
              <Input
                type="date"
                value={expectedReturnDate}
                onChange={(event) => setExpectedReturnDate(event.target.value)}
              />
            </Field>
          </div>

          <Field label="ملاحظة" hint="اختياري">
            <Textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>

          <div className="inv-panel__actions">
            <Button variant="primary" loading={pending === 'issue'} onClick={submit}>
              تسليم
            </Button>
          </div>
        </div>
      </section>

      <section className="inv-panel">
        <div className="inv-panel__head">
          <h3>آخر التسليمات</h3>
        </div>

        {issues.loading && !issues.data ? (
          <SkeletonRows rows={3} cols={4} />
        ) : issues.error ? (
          <ErrorState error={issues.error} onRetry={issues.refetch} />
        ) : (issues.data || []).length === 0 ? (
          <EmptyState icon="inbox" title="مفيش تسليمات" message="أول تسليم هيظهر هنا." inline />
        ) : (
          <div className="inv-cards">
            {(issues.data || []).map((issue) => (
              <article className={`inv-card${issue.voidedAt ? ' is-voided' : ''}`} key={issue.id}>
                <div className="inv-card__head">
                  <div>
                    <div className="inv-card__title">{issue.personName}</div>
                    <div className="inv-card__sub">
                      {formatDateTime(issue.issuedAt)} · سجّله {issue.issuedByName || '—'}
                    </div>
                  </div>
                  {issue.voidedAt ? (
                    <Badge kind="neutral">ملغي</Badge>
                  ) : (
                    <Badge kind="blue">اتسلّم</Badge>
                  )}
                </div>

                <ul className="inv-lines">
                  {issue.lines.map((line) => (
                    <li key={line.lineId}>
                      <span>{line.itemName}</span>
                      <span dir="ltr" className="inv-lines__qty">
                        {qtyWithUnit(line.qty, line.unit)}
                      </span>
                      {line.isReturnable && (
                        <span className="muted small">
                          رجع {line.qtyReturned} · ضايع {line.qtyLost}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>

                <div className="inv-card__meta">
                  {issue.expectedReturnDate && (
                    <span>
                      الرجوع المتوقع: {formatDate(issue.expectedReturnDate, { withDay: false })}
                    </span>
                  )}
                  {issue.requestId && <span>مرتبط بطلب #{issue.requestId}</span>}
                </div>

                {issue.voidedAt && (
                  <div className="inv-note-line">
                    اتلغى بواسطة {issue.voidedByName || '—'}: {issue.voidReason}
                  </div>
                )}

                {!issue.voidedAt && (
                  <div className="inv-card__actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setVoiding(issue)
                        setVoidReason('')
                      }}
                    >
                      إلغاء تسليم غلط
                    </Button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {voiding && (
        <Modal
          size="sm"
          title="إلغاء التسليم"
          sub={voiding.personName}
          onClose={() => setVoiding(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setVoiding(null)}>
                رجوع
              </Button>
              <Button variant="solid-danger" loading={pending === 'void'} onClick={doVoid}>
                تأكيد الإلغاء
              </Button>
            </>
          }
        >
          <Field label="السبب" required>
            <Textarea
              rows={3}
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
            />
          </Field>
          <p className="muted small">
            الإلغاء مسموح طول ما مفيش استرجاع اتسجل على التسليم ده.
          </p>
        </Modal>
      )}
    </div>
  )
}
