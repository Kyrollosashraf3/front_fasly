import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { usePageTitle } from '../../context/TitleContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState, Loading, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { PromotionAPI, ServiceYearAPI } from '../../lib/endpoints'
import './promotions.css'

const ACTIONS = [
  { value: 'promote', label: 'ترقية' },
  { value: 'move', label: 'نقل لفصل' },
  { value: 'stay', label: 'يفضل في فصله' },
  { value: 'close', label: 'إقفال التعيين' },
]

/** الترقية السنوية: معاينة الأولاد ثم تنفيذ، وإقفال تعيينات الخدام. */
export default function PromotionsPage() {
  usePageTitle('الترقية السنوية')
  const { classes = [] } = useAuth()
  const toast = useToast()
  const modal = useModal()

  const years = useQuery(() => ServiceYearAPI.list(), [])
  const yearList = years.data || []

  const [fromYearId, setFromYearId] = useState('')
  const [toYearId, setToYearId] = useState('')
  const [preview, setPreview] = useState(null)
  const [previewing, setPreviewing] = useState(false)
  const [decisions, setDecisions] = useState({})
  const [committing, setCommitting] = useState(false)
  const [closing, setClosing] = useState(false)
  const [newYear, setNewYear] = useState({ name: '', starts_on: '', ends_on: '' })
  const [addingYear, setAddingYear] = useState(false)

  useEffect(() => {
    if (!yearList.length) return
    const current = yearList.find((y) => y.is_current) || yearList[0]
    const previous =
      yearList.find((y) => y.id !== current.id && y.starts_on < current.starts_on) ||
      yearList.find((y) => y.id !== current.id) ||
      current
    setToYearId((v) => v || String(current.id))
    setFromYearId((v) => v || String(previous.id))
  }, [yearList])

  const batches = useQuery(() => PromotionAPI.batches(), [])
  const batchesList = batches.data || []

  const classOptions = useMemo(() => classes || [], [classes])
  const className = (id) => classOptions.find((c) => c.id === Number(id))?.name || '—'

  const runPreview = async () => {
    setPreviewing(true)
    try {
      const data = await PromotionAPI.preview({
        from_year_id: fromYearId ? Number(fromYearId) : null,
        to_year_id: toYearId ? Number(toYearId) : null,
      })
      setPreview(data)
      const next = {}
      for (const item of data.items || []) {
        next[item.assignment_id] = {
          action: item.action === 'promote' ? 'promote' : 'stay',
          to_class_id: item.proposed_class_id ?? item.from_class_id ?? null,
        }
      }
      setDecisions(next)
    } catch (err) {
      toast.error(err)
    } finally {
      setPreviewing(false)
    }
  }

  const setRow = (assignmentId, patch) =>
    setDecisions((current) => ({
      ...current,
      [assignmentId]: { ...(current[assignmentId] || {}), ...patch },
    }))

  const commit = async () => {
    if (!preview) return
    const items = (preview.items || []).map((item) => {
      const choice = decisions[item.assignment_id] || {}
      return {
        assignment_id: item.assignment_id,
        action: choice.action || 'stay',
        to_class_id:
          choice.action === 'close' || choice.action === 'year_closed'
            ? null
            : choice.to_class_id != null
              ? Number(choice.to_class_id)
              : null,
      }
    })
    if (!items.length) return
    const sure = await modal.confirm({
      title: 'تنفيذ الترقية؟',
      message: `هيتم إقفال ${items.length} تعيين قديم وفتح تعيينات السنة الجديدة. السجلات القديمة هتفضل محفوظة في التاريخ.`,
      confirmLabel: 'تنفيذ الترقية',
    })
    if (!sure) return
    setCommitting(true)
    try {
      const result = await PromotionAPI.commit({
        from_year_id: fromYearId ? Number(fromYearId) : null,
        to_year_id: toYearId ? Number(toYearId) : null,
        decisions: items,
      })
      toast.success(
        `تمت الترقية: اتقفل ${result.closed} واتفتح ${result.created}` +
          (result.skipped ? ` — اتخطى ${result.skipped}` : ''),
      )
      setPreview(null)
      setDecisions({})
      years.refetch()
      batches.refetch()
    } catch (err) {
      toast.error(err)
    } finally {
      setCommitting(false)
    }
  }

  const closeServants = async () => {
    const sure = await modal.confirm({
      title: 'إقفال تعيينات الخدام؟',
      message:
        'هيتم وقف تعيينات الخدام (خادم/أمين فصل) النشطة للسنة الحالية. مش هيتغير أدوار أبونا ولا السكرتارية ولا وسائل الإيضاح. بعد كده وزّع الخدام على الفصول من جديد.',
      confirmLabel: 'إقفال التعيينات',
      kind: 'danger',
    })
    if (!sure) return
    setClosing(true)
    try {
      const result = await PromotionAPI.closeServants({
        to_year_id: toYearId ? Number(toYearId) : null,
      })
      toast.success(`اتقفل ${result.closed} تعيين خادم.`)
      batches.refetch()
    } catch (err) {
      toast.error(err)
    } finally {
      setClosing(false)
    }
  }

  const addYear = async () => {
    if (!newYear.name.trim() || !newYear.starts_on || !newYear.ends_on) {
      toast.error('اكتب اسم السنة وتاريخ البداية والنهاية.')
      return
    }
    setAddingYear(true)
    try {
      await ServiceYearAPI.create({ ...newYear, is_current: true })
      toast.success('اتضافت السنة الخدمية.')
      setNewYear({ name: '', starts_on: '', ends_on: '' })
      years.refetch()
    } catch (err) {
      toast.error(err)
    } finally {
      setAddingYear(false)
    }
  }

  const columns = [
    {
      key: 'fullName',
      label: 'الولد',
      render: (row) => <span className="promo-name">{row.full_name}</span>,
    },
    {
      key: 'from',
      label: 'الفصل الحالي',
      render: (row) => row.from_class_name || '—',
    },
    {
      key: 'action',
      label: 'الإجراء',
      render: (row) => {
        const choice = decisions[row.assignment_id] || {}
        return (
          <Select
            value={choice.action || 'stay'}
            onChange={(e) =>
              setRow(row.assignment_id, { action: e.target.value })
            }
            style={{ minWidth: 130 }}
          >
            {ACTIONS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </Select>
        )
      },
    },
    {
      key: 'to',
      label: 'الفصل الجديد',
      render: (row) => {
        const choice = decisions[row.assignment_id] || {}
        if (choice.action === 'close' || choice.action === 'year_closed') return '—'
        return (
          <Select
            value={choice.to_class_id ?? ''}
            onChange={(e) =>
              setRow(row.assignment_id, {
                to_class_id: e.target.value ? Number(e.target.value) : null,
              })
            }
            style={{ minWidth: 150 }}
          >
            <option value="">— اختار فصل —</option>
            {classOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )
      },
    },
    {
      key: 'status',
      label: 'المقترح',
      render: (row) => (
        <Badge
          kind={
            row.action === 'promote'
              ? 'green'
              : row.action === 'stay'
                ? 'gold'
                : 'neutral'
          }
        >
          {row.action === 'promote'
            ? `→ ${row.proposed_class_name || ''}`
            : row.action === 'review'
              ? 'يحتاج قرار'
              : row.proposed_class_name || 'يفضل'}
        </Badge>
      ),
    },
  ]

  const batchesColumns = [
    { key: 'id', label: '#', render: (row) => row.id },
    {
      key: 'kind',
      label: 'النوع',
      render: (row) => (row.kind === 'servants' ? 'إقفال خدام' : 'ترقية أولاد'),
    },
    {
      key: 'at',
      label: 'التاريخ',
      render: (row) => (row.created_at ? new Date(row.created_at).toLocaleDateString('ar-EG') : '—'),
    },
    { key: 'closed', label: 'اتقفل', render: (row) => row.closed_count },
    { key: 'created', label: 'اتفتح', render: (row) => row.created_count },
    { key: 'skipped', label: 'اتخطى', render: (row) => row.skipped_count },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <div className="page-head__sub">
            الترقية = إقفال تعيين السنة القديمة وفتح تعيين جديد. سجلات كل سنة بتفضل
            في تاريخ الشخص.
          </div>
        </div>
      </div>

      <section className="promo-card">
        <h2 className="promo-title">السنة الخدمية</h2>
        {years.loading && !years.data ? (
          <Loading label="جارٍ تحميل السنوات..." />
        ) : years.error ? (
          <ErrorState error={years.error} onRetry={years.refetch} />
        ) : (
          <>
            <div className="promo-row">
              <Field label="من سنة" htmlFor="promo-from">
                <Select
                  id="promo-from"
                  value={fromYearId}
                  onChange={(e) => setFromYearId(e.target.value)}
                >
                  <option value="">— كل التعيينات النشطة —</option>
                  {yearList.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name} {y.is_current ? '(الحالية)' : ''}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="إلى سنة" htmlFor="promo-to">
                <Select
                  id="promo-to"
                  value={toYearId}
                  onChange={(e) => setToYearId(e.target.value)}
                >
                  {yearList.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name} {y.is_current ? '(الحالية)' : ''}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button
                variant="primary"
                loading={previewing}
                onClick={runPreview}
                icon={<Icon name="refresh" size={16} />}
              >
                معاينة ترقية الأولاد
              </Button>
            </div>

            <div className="promo-addyear">
              <span className="muted small">إضافة سنة خدمية جديدة:</span>
              <Input
                placeholder="2027/2028"
                value={newYear.name}
                onChange={(e) => setNewYear((v) => ({ ...v, name: e.target.value }))}
              />
              <Input
                type="date"
                value={newYear.starts_on}
                onChange={(e) =>
                  setNewYear((v) => ({ ...v, starts_on: e.target.value }))
                }
              />
              <Input
                type="date"
                value={newYear.ends_on}
                onChange={(e) =>
                  setNewYear((v) => ({ ...v, ends_on: e.target.value }))
                }
              />
              <Button variant="secondary" loading={addingYear} onClick={addYear}>
                إضافة وتحديدها حالية
              </Button>
            </div>
          </>
        )}
      </section>

      <section className="promo-card">
        <div className="promo-head">
          <div>
            <h2 className="promo-title">ترقية الأولاد</h2>
            <p className="muted small">
              الترقية تلقائية للفصل التالي. «شباب» والفصول بدون فصل تالي تحتاج قرار
              يدوي. راجع كل صف قبل التنفيذ.
            </p>
          </div>
          {preview && (
            <Button
              variant="accent"
              loading={committing}
              onClick={commit}
              icon={<Icon name="check" size={16} />}
            >
              تنفيذ الترقية ({preview.items?.length || 0})
            </Button>
          )}
        </div>

        {previewing && !preview ? (
          <SkeletonRows rows={5} cols={5} />
        ) : !preview ? (
          <EmptyState
            icon="refresh"
            title="ابدأ بالمعاينة"
            message="اختار السنة القديمة والجديدة واضغط «معاينة ترقية الأولاد»."
          />
        ) : (preview.items || []).length === 0 ? (
          <p className="muted small">مفيش أولاد نشطين في النطاق ده.</p>
        ) : (
          <>
            <div className="promo-summary">
              <Badge kind="navy">الكل {preview.summary?.total || 0}</Badge>
              <Badge kind="green">ترقية تلقائية {preview.summary?.promote || 0}</Badge>
              <Badge kind="gold">يفضل {preview.summary?.stay || 0}</Badge>
              <Badge kind="neutral">يحتاج قرار {preview.summary?.review || 0}</Badge>
            </div>
            <Table
              columns={columns}
              rows={preview.items || []}
              rowKey={(row) => row.assignment_id}
              stackOnMobile
            />
          </>
        )}
      </section>

      <section className="promo-card">
        <div className="promo-head">
          <div>
            <h2 className="promo-title">إقفال تعيينات الخدام</h2>
            <p className="muted small">
              بزرار واحد: يقفل تعيينات الخدام وأمناء الفصول النشطة (سبب الإقفال:
              إقفال السنة). بعدها وزّعهم على الفصول من جديد. أبونا والسكرتارية
              ووسائل الإيضاح ثابتين.
            </p>
          </div>
          <Button
            variant="danger"
            loading={closing}
            onClick={closeServants}
            icon={<Icon name="close" size={16} />}
          >
            إقفال تعيينات الخدام
          </Button>
        </div>
      </section>

      <section className="promo-card">
        <h2 className="promo-title">سجل عمليات الترقية</h2>
        {batches.loading && !batches.data ? (
          <SkeletonRows rows={3} cols={5} />
        ) : (batchesList || []).length === 0 ? (
          <p className="muted small">مفيش عمليات ترقية لسه.</p>
        ) : (
          <Table
            columns={batchesColumns}
            rows={batchesList}
            rowKey={(row) => row.id}
            compact
            stackOnMobile
          />
        )}
      </section>
    </>
  )
}
