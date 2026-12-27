import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { usePageTitle } from '../../context/TitleContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Field, Select } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState, Loading, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { ClassAPI, PromotionAPI, ServiceYearAPI } from '../../lib/endpoints'
import './promotions.css'

const ACTIONS = [
  { value: 'promote', label: 'ترقية' },
  { value: 'move', label: 'نقل لفصل' },
  { value: 'close', label: 'إقفال التعيين' },
]

/** Next academic year label: 1743 -> 1744, 2026/2027 -> 2027/2028. */
function nextYearLabel(name) {
  const text = String(name || '').trim()
  const parts = text.match(/\d+/g)
  if (!parts) return ''
  if (parts.length >= 2) {
    const start = Number(parts[0])
    const end = Number(parts[1])
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return ''
    return `${String(start + 1).padStart(parts[0].length, '0')}/${String(end + 1).padStart(parts[1].length, '0')}`
  }
  if (parts[0].length >= 4) {
    return String(Number(parts[0]) + 1).padStart(parts[0].length, '0')
  }
  return ''
}

/** الترقية السنوية: معاينة فصل من سنة لسنة، تنفيذ، وإقفال تعيينات الخدام. */
export default function PromotionsPage() {
  usePageTitle('الترقية السنوية')
  const { classes = [] } = useAuth()
  const toast = useToast()
  const modal = useModal()

  const years = useQuery(() => ServiceYearAPI.list(), [])
  const classYears = useQuery(() => ClassAPI.years(), [])
  const yearList = useMemo(() => years.data || [], [years.data])

  const [fromClassId, setFromClassId] = useState('')
  const [toClassId, setToClassId] = useState('')
  const [preview, setPreview] = useState(null)
  const [previewing, setPreviewing] = useState(false)
  const [decisions, setDecisions] = useState({})
  const [removed, setRemoved] = useState(() => new Set())
  const [committing, setCommitting] = useState(false)
  const [closing, setClosing] = useState(false)

  // السنة الحالية = السنة المثبتة من السوبر أدمن أو سنة آخر حضور، والي بعدها +1.
  const currentName = classYears.data?.current_year || ''
  const fromYear = useMemo(() => {
    if (!yearList.length) return null
    return (
      yearList.find((y) => y.name === currentName) ||
      yearList.find((y) => y.is_current) ||
      yearList[0]
    )
  }, [yearList, currentName])
  const toYear = useMemo(() => {
    if (!fromYear) return null
    const nextName = nextYearLabel(fromYear.name)
    return (
      yearList.find((y) => y.name === nextName) ||
      (nextName ? { id: null, name: nextName, pending: true } : null)
    )
  }, [yearList, fromYear])

  const fromClasses = useMemo(
    () =>
      classes.filter(
        (c) =>
          c.academic_year === (fromYear?.name || '') &&
          !c.is_terminal &&
          c.next_class_id &&
          c.next_class_id !== c.id,
      ),
    [classes, fromYear],
  )
  const toClasses = useMemo(
    () => classes.filter((c) => c.academic_year === (toYear?.name || '')),
    [classes, toYear],
  )

  const batches = useQuery(() => PromotionAPI.batches(), [])
  const batchesList = batches.data || []

  // reset class picks when the active years change
  useEffect(() => {
    setFromClassId('')
    setToClassId('')
    setPreview(null)
    setDecisions({})
    setRemoved(new Set())
  }, [fromYear?.id, toYear?.id])

  const visibleItems = useMemo(
    () => (preview?.items || []).filter((item) => !removed.has(item.assignment_id)),
    [preview, removed],
  )

  const runPreview = async () => {
    if (!fromYear?.id || !toYear?.id) {
      toast.error('السنة الجديدة لسه متجهزتش. حدّث الصفحة أو أعد المحاولة.')
      return
    }
    if (!fromClassId) {
      toast.error('اختار الفصل اللي عايز ترقيه الأول.')
      return
    }
    setPreviewing(true)
    try {
      const data = await PromotionAPI.preview({
        from_year_id: Number(fromYear.id),
        to_year_id: Number(toYear.id),
        from_class_id: Number(fromClassId),
        to_class_id: toClassId ? Number(toClassId) : null,
      })
      setPreview(data)
      const next = {}
      for (const item of data.items || []) {
        next[item.assignment_id] = {
          action: 'promote',
          to_class_id: item.proposed_class_id ?? null,
        }
      }
      setDecisions(next)
      setRemoved(new Set())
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

  const removeRow = (assignmentId) => {
    setRemoved((current) => new Set(current).add(assignmentId))
  }

  const commit = async () => {
    if (!preview) return
    const items = visibleItems.map((item) => {
      const choice = decisions[item.assignment_id] || {}
      return {
        assignment_id: item.assignment_id,
        action: choice.action || 'promote',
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
        from_year_id: Number(fromYear.id),
        to_year_id: Number(toYear.id),
        decisions: items,
      })
      toast.success(
        `تمت الترقية: اتقفل ${result.closed} واتفتح ${result.created}` +
          (result.skipped ? ` — اتخطى ${result.skipped}` : ''),
      )
      setPreview(null)
      setDecisions({})
      setRemoved(new Set())
      batches.refetch()
      if (pastOpen) pastYears.refetch()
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
        to_year_id: toYear?.id ? Number(toYear.id) : null,
      })
      toast.success(`اتقفل ${result.closed} تعيين خادم.`)
      batches.refetch()
    } catch (err) {
      toast.error(err)
    } finally {
      setClosing(false)
    }
  }

  /* ------------------------------------------------------ past years report */
  const [pastOpen, setPastOpen] = useState(false)
  const [pastYears, setPastYears] = useState({ data: null, loading: false, error: null })
  const [activeYearId, setActiveYearId] = useState(null)
  const [pastDetail, setPastDetail] = useState({ data: null, loading: false, error: null })

  const loadPastYears = async () => {
    setPastYears((s) => ({ ...s, loading: true, error: null }))
    try {
      const rows = await PromotionAPI.pastYears()
      setPastYears({ data: rows, loading: false, error: null })
    } catch (err) {
      setPastYears({ data: [], loading: false, error: err })
    }
  }

  const togglePast = () => {
    const next = !pastOpen
    setPastOpen(next)
    if (next && !pastYears.data) loadPastYears()
  }

  const openPastYear = async (yearId) => {
    if (activeYearId === yearId && pastDetail.data) {
      setActiveYearId(null)
      setPastDetail({ data: null, loading: false, error: null })
      return
    }
    setActiveYearId(yearId)
    setPastDetail({ data: null, loading: true, error: null })
    try {
      const data = await PromotionAPI.pastYear(yearId)
      setPastDetail({ data, loading: false, error: null })
    } catch (err) {
      setPastDetail({ data: null, loading: false, error: err })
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
            value={choice.action || 'promote'}
            onChange={(e) => setRow(row.assignment_id, { action: e.target.value })}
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
            {toClasses.map((c) => (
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
        <Badge kind="green">
          {row.from_class_name || '—'} → {row.proposed_class_name || '—'}
        </Badge>
      ),
    },
    {
      key: 'drop',
      label: '',
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          title="شيل الولد من الترقية"
          aria-label={`شيل ${row.full_name} من الترقية`}
          onClick={() => removeRow(row.assignment_id)}
          icon={<Icon name="trash" size={15} />}
        />
      ),
    },
  ]

  const pastColumns = [
    {
      key: 'fullName',
      label: 'الولد',
      render: (row) => <span className="promo-name">{row.full_name}</span>,
    },
    { key: 'class', label: 'الفصل', render: (row) => row.class_name || '—' },
    {
      key: 'attendance',
      label: 'نسبة حضور الخدمة',
      render: (row) => `${row.attendance_percent}% (${row.present}/${row.sessions})`,
    },
    {
      key: 'liturgy',
      label: 'نسبة القداس',
      render: (row) => `${row.liturgy_percent}% (${row.liturgy}/${row.sessions})`,
    },
    {
      key: 'followups',
      label: 'عدد الافتقادات',
      render: (row) => row.follow_ups_count ?? 0,
    },
    {
      key: 'tokens',
      label: 'الطايو المستلم',
      render: (row) => row.tokens_received ?? 0,
    },
    {
      key: 'notes',
      label: 'ملحوظات الافتقاد',
      render: (row) =>
        (row.notes || []).length === 0 ? (
          <span className="muted small">—</span>
        ) : (
          <ul className="promo-notes">
            {row.notes.map((note, index) => (
              <li key={`${row.assignment_id}-${index}`}>
                {note.date ? <span className="promo-note-date">{note.date}</span> : null}
                {note.note}
              </li>
            ))}
          </ul>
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

  const yearsLoading = years.loading && !years.data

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
        {yearsLoading ? (
          <Loading label="جارٍ تحميل السنوات..." />
        ) : years.error ? (
          <ErrorState error={years.error} onRetry={years.refetch} />
        ) : !fromYear || !toYear ? (
          <p className="muted small">مفيش سنوات خدمية جاهزة للترقية.</p>
        ) : (
          <div className="promo-row">
            <Field label="من سنة" htmlFor="promo-from">
              <Select id="promo-from" value={fromYear.name} disabled>
                <option value={fromYear.name}>{fromYear.name}</option>
              </Select>
            </Field>
            <Field label="إلى سنة" htmlFor="promo-to">
              <Select id="promo-to" value={toYear.name} disabled>
                <option value={toYear.name}>{toYear.name}</option>
              </Select>
            </Field>
          </div>
        )}
      </section>

      <section className="promo-card">
        <div className="promo-head">
          <div>
            <h2 className="promo-title">ترقية الأولاد</h2>
          </div>
          {preview && visibleItems.length > 0 && (
            <Button
              variant="accent"
              loading={committing}
              onClick={commit}
              icon={<Icon name="check" size={16} />}
            >
              تنفيذ الترقية ({visibleItems.length})
            </Button>
          )}
        </div>

        <div className="promo-row">
          <Field label="من فصل" htmlFor="promo-from-class">
            <Select
              id="promo-from-class"
              value={fromClassId}
              onChange={(e) => setFromClassId(e.target.value)}
              searchable
            >
              <option value="">— اختار الفصل —</option>
              {fromClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="إلى فصل (اختياري)" htmlFor="promo-to-class">
            <Select
              id="promo-to-class"
              value={toClassId}
              onChange={(e) => setToClassId(e.target.value)}
              searchable
            >
              <option value="">— حسب الفصل التالي —</option>
              {toClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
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
            معاينة الترقية
          </Button>
        </div>

        {fromClasses.length === 0 && fromYear ? (
          <p className="muted small">
            مفيش فصول في سنة {fromYear.name} ليها فصل تالي متسجل. حدّد الفصل التالي
            للفصول الأول من صفحة الفصول.
          </p>
        ) : null}

        {previewing && !preview ? (
          <SkeletonRows rows={5} cols={5} />
        ) : !preview ? (
          <EmptyState
            icon="refresh"
            title="ابدأ بالمعاينة"
            message="اختار الفصل واضغط «معاينة الترقية»."
          />
        ) : visibleItems.length === 0 ? (
          <p className="muted small">مفيش أولاد في الفصل ده محتاجين ترقية.</p>
        ) : (
          <>
            <div className="promo-summary">
              <Badge kind="navy">الكل {visibleItems.length}</Badge>
              <Badge kind="green">ترقية {visibleItems.length}</Badge>
            </div>
            <Table
              columns={columns}
              rows={visibleItems}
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

      <section className="promo-card">
        <div className="promo-head">
          <h2 className="promo-title">كشف أعمال السنوات السابقة</h2>
          <Button
            variant="secondary"
            onClick={togglePast}
            icon={<Icon name={pastOpen ? 'chevron' : 'eye'} size={16} />}
          >
            السنوات الماضية
          </Button>
        </div>

        {pastOpen && (
          <>
            {pastYears.loading ? (
              <Loading label="جارٍ تحميل السنوات الماضية..." />
            ) : pastYears.error ? (
              <ErrorState error={pastYears.error} onRetry={loadPastYears} />
            ) : (pastYears.data || []).length === 0 ? (
              <p className="muted small">مفيش سنوات ماضية فيها بيانات أولاد.</p>
            ) : (
              <div className="promo-years">
                {pastYears.data.map((y) => (
                  <button
                    key={y.id}
                    type="button"
                    className={`promo-year-chip${activeYearId === y.id ? ' is-on' : ''}`}
                    onClick={() => openPastYear(y.id)}
                  >
                    <span>{y.name}</span>
                    <span className="promo-year-count">{y.boys_count} ولد</span>
                  </button>
                ))}
              </div>
            )}

            {activeYearId != null && (
              <div className="promo-past-detail">
                {pastDetail.loading ? (
                  <Loading label="جارٍ تحميل بيانات السنة..." />
                ) : pastDetail.error ? (
                  <ErrorState
                    error={pastDetail.error}
                    onRetry={() => openPastYear(activeYearId)}
                  />
                ) : pastDetail.data ? (
                  (pastDetail.data.rows || []).length === 0 ? (
                    <p className="muted small">مفيش أولاد مسجلين في السنة دي.</p>
                  ) : (
                    <Table
                      columns={pastColumns}
                      rows={pastDetail.data.rows}
                      rowKey={(row) => row.assignment_id}
                      stackOnMobile
                    />
                  )
                ) : null}
              </div>
            )}
          </>
        )}
      </section>
    </>
  )
}
