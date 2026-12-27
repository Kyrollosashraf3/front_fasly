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
import { BoyAPI, ClassAPI, PromotionAPI, ServiceYearAPI } from '../../lib/endpoints'
import { copticYearLabel } from '../../lib/format'
import './promotions.css'

const ACTIONS = [
  { value: 'promote', label: 'ترقية' },
  { value: 'move', label: 'نقل لفصل' },
  { value: 'close', label: 'إقفال التعيين' },
]

/** Same class year, comparing Coptic numbers even when one is legacy 2026/2027. */
function sameYear(a, b) {
  const left = String(a || '').trim()
  const right = String(b || '').trim()
  if (!left || !right) return false
  return left === right || copticYearLabel(left) === copticYearLabel(right)
}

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
  const { classes: scopedClasses = [], allClasses = [] } = useAuth()
  const classes = allClasses.length ? allClasses : scopedClasses
  const toast = useToast()
  const modal = useModal()

  const years = useQuery(() => ServiceYearAPI.list(), [])
  const classYears = useQuery(() => ClassAPI.years(), [])
  const yearList = useMemo(() => years.data || [], [years.data])

  const [fromYearId, setFromYearId] = useState('')
  const [toYearId, setToYearId] = useState('')
  const [fromClassId, setFromClassId] = useState('')
  const [toClassId, setToClassId] = useState('')
  const [mappings, setMappings] = useState([])
  const [preview, setPreview] = useState(null)
  const [previewing, setPreviewing] = useState(false)
  const [decisions, setDecisions] = useState({})
  const [removed, setRemoved] = useState(() => new Set())
  const [committing, setCommitting] = useState(false)
  const [closing, setClosing] = useState(false)
  const [singleBoyId, setSingleBoyId] = useState('')
  const [singleToClassId, setSingleToClassId] = useState('')
  const [boyMoves, setBoyMoves] = useState([])
  const [movingBoy, setMovingBoy] = useState(false)
  const directoryBoys = useQuery(() => BoyAPI.list(), [])

  // السنة الحالية = السنة المثبتة من السوبر أدمن أو سنة آخر حضور، والي بعدها +1.
  // والأدمن يقدر يغيّر «من سنة» و«إلى سنة» من الاختيارات فوق.
  const currentName = classYears.data?.current_year || ''
  const autoFromYear = useMemo(() => {
    if (!yearList.length) return null
    return (
      yearList.find((y) => y.name === currentName) ||
      yearList.find((y) => sameYear(y.name, currentName)) ||
      yearList.find((y) => y.is_current) ||
      yearList[0]
    )
  }, [yearList, currentName])
  const fromYear = useMemo(
    () => yearList.find((y) => String(y.id) === String(fromYearId)) || autoFromYear,
    [yearList, fromYearId, autoFromYear],
  )
  const toYear = useMemo(() => {
    const chosen = yearList.find((y) => String(y.id) === String(toYearId))
    if (chosen) return chosen
    if (!fromYear) return null
    const nextName = nextYearLabel(fromYear.name)
    if (!nextName) return null
    return (
      yearList.find((y) => y.name === nextName) ||
      yearList.find((y) => sameYear(y.name, nextName)) ||
      { id: null, name: nextName, pending: true }
    )
  }, [yearList, toYearId, fromYear])

  const classesById = useMemo(
    () => new Map(classes.map((c) => [Number(c.id), c])),
    [classes],
  )
  const fromClasses = useMemo(
    () => classes.filter((c) => sameYear(c.academic_year, fromYear?.name)),
    [classes, fromYear],
  )
  const toClasses = useMemo(
    () => classes.filter((c) => sameYear(c.academic_year, toYear?.name)),
    [classes, toYear],
  )
  const classOptionLabel = (c) => {
    const name = String(c.name || '').trim()
    const year = copticYearLabel(c.academic_year)
    if (!year || name.includes(year)) return name
    return `${name} — ${year}`
  }
  const yearBoys = useMemo(() => {
    const rows = directoryBoys.data || []
    return rows
      .filter((boy) => {
        const cls = classesById.get(Number(boy.classId))
        return cls && sameYear(cls.academic_year, fromYear?.name)
      })
      .sort((a, b) => String(a.fullName || '').localeCompare(String(b.fullName || ''), 'ar'))
  }, [directoryBoys.data, classesById, fromYear])

  const batches = useQuery(() => PromotionAPI.batches(), [])
  const batchesList = batches.data || []

  // reset class picks when the active years change
  useEffect(() => {
    setFromClassId('')
    setToClassId('')
    setMappings([])
    setPreview(null)
    setDecisions({})
    setRemoved(new Set())
    setSingleBoyId('')
    setSingleToClassId('')
    setBoyMoves([])
  }, [fromYear?.id, toYear?.id])

  const visibleItems = useMemo(
    () => (preview?.items || []).filter((item) => !removed.has(item.assignment_id)),
    [preview, removed],
  )

  const addMapping = () => {
    if (!fromClassId) {
      toast.error('اختار الفصل اللي عايز ترقيه الأول.')
      return
    }
    if (fromClassId !== 'all' && !toClassId) {
      toast.error('اختار الفصل الجديد.')
      return
    }
    const entry = {
      key: `${fromClassId}:${fromClassId === 'all' ? '' : toClassId}`,
      fromClassId,
      toClassId: fromClassId === 'all' ? '' : toClassId,
    }
    if (mappings.some((m) => m.key === entry.key)) {
      toast.error('التعيين ده مضاف بالفعل.')
      return
    }
    setMappings((current) => [...current, entry])
    setFromClassId('')
    setToClassId('')
  }

  const removeMapping = (key) =>
    setMappings((current) => current.filter((m) => m.key !== key))

  const mappingLabel = (entry) => {
    if (entry.fromClassId === 'all') return 'كل الفصول (حسب الفصل التالي)'
    const fromCls = classesById.get(Number(entry.fromClassId))
    const toCls = entry.toClassId ? classesById.get(Number(entry.toClassId)) : null
    return `${fromCls?.name || 'فصل'} ← ${toCls ? classOptionLabel(toCls) : 'حسب الفصل التالي'}`
  }

  const runPreview = async () => {
    if (!fromYear?.id || !toYear?.id) {
      toast.error('السنة الجديدة لسه متجهزتش. حدّث الصفحة أو أعد المحاولة.')
      return
    }
    const queue = mappings.length
      ? mappings
      : fromClassId
        ? [
            {
              key: 'current',
              fromClassId,
              toClassId: fromClassId === 'all' ? '' : toClassId,
            },
          ]
        : []
    if (!queue.length) {
      toast.error('اختار الفصل أو «كل الفصول» ثم اضغط «معاينة الترقية».')
      return
    }
    setPreviewing(true)
    try {
      const responses = await Promise.all(
        queue.map((entry) =>
          PromotionAPI.preview({
            from_year_id: Number(fromYear.id),
            to_year_id: Number(toYear.id),
            from_class_id: entry.fromClassId === 'all' ? null : Number(entry.fromClassId),
            to_class_id:
              entry.fromClassId !== 'all' && entry.toClassId
                ? Number(entry.toClassId)
                : null,
          }),
        ),
      )
      const items = []
      const seen = new Set()
      for (const data of responses) {
        for (const item of data.items || []) {
          if (seen.has(item.assignment_id)) continue
          seen.add(item.assignment_id)
          items.push(item)
        }
      }
      const next = {}
      for (const item of items) {
        const targetCls = classesById.get(Number(item.proposed_class_id))
        const toNewYear = targetCls ? sameYear(targetCls.academic_year, toYear.name) : true
        next[item.assignment_id] = {
          action: toNewYear ? 'promote' : 'move',
          to_class_id: item.proposed_class_id ?? null,
        }
      }
      setPreview({ ...(responses[0] || {}), items })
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
      directoryBoys.refetch()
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

  /* ------------------------------------------- single-boy / group transfer */
  const singleBoy = useMemo(
    () => yearBoys.find((b) => String(b.assignmentId) === String(singleBoyId)) || null,
    [yearBoys, singleBoyId],
  )
  const singleFromClass = singleBoy ? classesById.get(Number(singleBoy.classId)) : null

  const addBoyMove = () => {
    if (!singleBoy) return toast.error('اختار الولد الأول.')
    if (!singleToClassId) return toast.error('اختار الولد يروح لفين.')
    if (String(singleToClassId) === String(singleBoy.classId)) {
      return toast.error('الولد في الفصل ده بالفعل.')
    }
    if (boyMoves.some((m) => String(m.assignmentId) === String(singleBoy.assignmentId))) {
      return toast.error('الولد ده مضاف للقائمة بالفعل.')
    }
    const target = classesById.get(Number(singleToClassId))
    setBoyMoves((current) => [
      ...current,
      {
        assignmentId: singleBoy.assignmentId,
        name: singleBoy.fullName,
        fromClassName: singleFromClass?.name || '—',
        fromClassId: singleBoy.classId,
        toClassId: Number(singleToClassId),
        toLabel: target ? classOptionLabel(target) : '—',
      },
    ])
    setSingleBoyId('')
    setSingleToClassId('')
  }

  const commitBoyMoves = async () => {
    const queue = boyMoves.length
      ? boyMoves
      : singleBoy && singleToClassId
        ? [
            {
              assignmentId: singleBoy.assignmentId,
              name: singleBoy.fullName,
              fromClassId: singleBoy.classId,
              toClassId: Number(singleToClassId),
            },
          ]
        : []
    if (!queue.length) {
      toast.error('اختار الولد والفصل الجديد.')
      return
    }
    if (!fromYear?.id) {
      toast.error('السنة الحالية مش جاهزة.')
      return
    }
    const invalid = queue.find(
      (entry) => String(entry.toClassId) === String(entry.fromClassId),
    )
    if (invalid) {
      toast.error('الولد في الفصل ده بالفعل.')
      return
    }
    const decisionsPayload = queue.map((entry) => {
      const target = classesById.get(Number(entry.toClassId))
      const toNewYear = target ? sameYear(target.academic_year, toYear?.name) : false
      return {
        assignment_id: Number(entry.assignmentId),
        action: toNewYear ? 'promote' : 'move',
        to_class_id: Number(entry.toClassId),
      }
    })
    const names = queue.map((entry) => entry.name).join('، ')
    const sure = await modal.confirm({
      title: queue.length > 1 ? `نقل ${queue.length} أولاد؟` : 'نقل الولد؟',
      message: `هيتم إقفال التعيين الحالي وفتح تعيين جديد: ${names}. السجلات القديمة هتفضل محفوظة في التاريخ.`,
      confirmLabel: 'تنفيذ النقل',
    })
    if (!sure) return
    setMovingBoy(true)
    try {
      const result = await PromotionAPI.commit({
        from_year_id: Number(fromYear.id),
        to_year_id: toYear?.id ? Number(toYear.id) : Number(fromYear.id),
        decisions: decisionsPayload,
      })
      toast.success(
        `تم النقل: اتقفل ${result.closed} واتفتح ${result.created}` +
          (result.skipped ? ` — اتخطى ${result.skipped}` : ''),
      )
      setBoyMoves([])
      setSingleBoyId('')
      setSingleToClassId('')
      setPreview(null)
      setDecisions({})
      batches.refetch()
      directoryBoys.refetch()
    } catch (err) {
      toast.error(err)
    } finally {
      setMovingBoy(false)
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
                {classOptionLabel(c)}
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
            <Field label="من سنة (التقويم القبطي)" htmlFor="promo-from">
              <Select
                id="promo-from"
                value={fromYear.id != null ? String(fromYear.id) : ''}
                onChange={(e) => {
                  setFromYearId(e.target.value)
                  setToYearId('')
                }}
              >
                {yearList.map((y) => (
                  <option key={y.id} value={y.id}>
                    {copticYearLabel(y.name)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="إلى سنة (التقويم القبطي)" htmlFor="promo-to">
              <Select
                id="promo-to"
                value={toYear.id != null ? String(toYear.id) : ''}
                onChange={(e) => setToYearId(e.target.value)}
              >
                {toYear.id == null && (
                  <option value="">{copticYearLabel(toYear.name)}</option>
                )}
                {yearList.map((y) => (
                  <option key={y.id} value={y.id}>
                    {copticYearLabel(y.name)}
                  </option>
                ))}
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
              <option value="all">كل الفصول (ترقية جماعية)</option>
              {fromClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {classOptionLabel(c)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="إلى فصل" htmlFor="promo-to-class">
            <Select
              id="promo-to-class"
              value={toClassId}
              onChange={(e) => setToClassId(e.target.value)}
              disabled={fromClassId === 'all'}
              searchable
            >
              <option value="">— حسب الفصل التالي —</option>
              {toClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {classOptionLabel(c)}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="secondary"
            onClick={addMapping}
            icon={<Icon name="plus" size={16} />}
          >
            إضافة تعيين
          </Button>
          <Button
            variant="primary"
            loading={previewing}
            onClick={runPreview}
            icon={<Icon name="refresh" size={16} />}
          >
            معاينة الترقية
          </Button>
        </div>

        <p className="muted small">
          تقدر تعمل أكتر من تعيين: اختار «من فصل» و«إلى فصل» واضغط «إضافة تعيين»،
          وبعد ما تخلص اضغط «معاينة الترقية». أو اختار «كل الفصول» لترقية كل
          الفصول مرة واحدة حسب الفصل التالي المسجل لكل فصل.
        </p>

        {mappings.length > 0 && (
          <ul className="promo-mappings">
            {mappings.map((entry) => (
              <li key={entry.key}>
                <Badge kind="navy">{mappingLabel(entry)}</Badge>
                <button
                  type="button"
                  className="promo-mappings__remove"
                  aria-label="شيل التعيين"
                  title="شيل التعيين"
                  onClick={() => removeMapping(entry.key)}
                >
                  <Icon name="close" size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}

        {fromClasses.length === 0 && fromYear ? (
          <p className="muted small">
            مفيش فصول مسجلة في سنة {copticYearLabel(fromYear.name)}. ضيف الفصول من
            صفحة الفصول الأول.
          </p>
        ) : null}
        {toClasses.length === 0 && toYear ? (
          <p className="muted small">
            مفيش فصول مسجلة في سنة {copticYearLabel(toYear.name)}. ضيف فصول السنة
            الجديدة من صفحة الفصول الأول.
          </p>
        ) : null}

        {previewing && !preview ? (
          <SkeletonRows rows={5} cols={5} />
        ) : !preview ? (
          <EmptyState
            icon="refresh"
            title="ابدأ بالمعاينة"
            message="اختار الفصل أو «كل الفصول» واضغط «معاينة الترقية»."
          />
        ) : visibleItems.length === 0 ? (
          <p className="muted small">
            مفيش أولاد نشطين في الاختيار ده محتاجين ترقية. لو مش مختار «كل الفصول»،
            حدّد الفصل الجديد يدويًا أو اضبط «الفصل التالي» للفصل من صفحة الفصول.
          </p>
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
            <h2 className="promo-title">نقل ولد أو مجموعة أولاد</h2>
            <p className="muted small">
              اختار الولد، هيظهر فصله الحالي، واختار الفصل اللي يروح له (سنة جديدة أو
              نفس السنة زي نقل من اجتماع شباب لاجتماع خدام). تقدر تضيف أكتر من ولد
              وتنفذهم مرة واحدة.
            </p>
          </div>
          {(boyMoves.length > 0 || (singleBoy && singleToClassId)) && (
            <Button
              variant="accent"
              loading={movingBoy}
              onClick={commitBoyMoves}
              icon={<Icon name="check" size={16} />}
            >
              {boyMoves.length > 1
                ? `تنفيذ نقل ${boyMoves.length} أولاد`
                : 'تنفيذ النقل'}
            </Button>
          )}
        </div>

        {directoryBoys.loading && !directoryBoys.data ? (
          <SkeletonRows rows={2} cols={3} />
        ) : (
          <div className="promo-row">
            <Field label="الولد" htmlFor="promo-boy">
              <Select
                id="promo-boy"
                value={singleBoyId}
                onChange={(e) => setSingleBoyId(e.target.value)}
                searchable
                searchPlaceholder="ابحث باسم الولد..."
              >
                <option value="">— اختار الولد —</option>
                {yearBoys.map((boy) => (
                  <option key={boy.assignmentId} value={boy.assignmentId}>
                    {boy.fullName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="الفصل الحالي" htmlFor="promo-boy-current">
              <Input
                id="promo-boy-current"
                readOnly
                value={
                  singleFromClass
                    ? classOptionLabel(singleFromClass)
                    : singleBoy
                      ? '—'
                      : 'اختار الولد'
                }
              />
            </Field>
            <Field label="يروح لفين" htmlFor="promo-boy-to">
              <Select
                id="promo-boy-to"
                value={singleToClassId}
                onChange={(e) => setSingleToClassId(e.target.value)}
                searchable
              >
                <option value="">— اختار الفصل الجديد —</option>
                {classes
                  .filter((c) => !singleBoy || c.id !== singleBoy.classId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {classOptionLabel(c)}
                    </option>
                  ))}
              </Select>
            </Field>
            <Button
              variant="secondary"
              onClick={addBoyMove}
              icon={<Icon name="plus" size={16} />}
            >
              إضافة ولد تاني
            </Button>
          </div>
        )}

        {yearBoys.length === 0 && !directoryBoys.loading && (
          <p className="muted small">
            مفيش أولاد نشطين في فصول سنة {copticYearLabel(fromYear?.name || '')}.
          </p>
        )}

        {boyMoves.length > 0 && (
          <ul className="promo-moves">
            {boyMoves.map((entry) => (
              <li key={entry.assignmentId}>
                <span className="promo-name">{entry.name}</span>
                <Badge kind="navy">
                  {entry.fromClassName} ← {entry.toLabel}
                </Badge>
                <button
                  type="button"
                  className="promo-mappings__remove"
                  aria-label={`شيل ${entry.name}`}
                  title="شيل الولد من القائمة"
                  onClick={() =>
                    setBoyMoves((current) =>
                      current.filter((m) => m.assignmentId !== entry.assignmentId),
                    )
                  }
                >
                  <Icon name="close" size={13} />
                </button>
              </li>
            ))}
          </ul>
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
                    <span>{copticYearLabel(y.name)}</span>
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
