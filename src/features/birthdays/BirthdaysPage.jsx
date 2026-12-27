import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../context/TitleContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { DashboardAPI } from '../../lib/endpoints'
import { classesForStage, stageLabel } from '../../lib/stages'
import { Button } from '../../components/ui/Button'
import { Select } from '../../components/ui/Field'
import { StageSelect } from '../../components/ui/StageSelect'
import { Toolbar, ToolbarSpacer, Tabs } from '../../components/ui/Toolbar'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Icon } from '../../components/ui/Icon'
import { ContactActions } from '../../components/ui/ContactActions'
import { formatDate, formatPercent } from '../../lib/format'
import { CompetitionDialog } from '../dashboard/parts/CompetitionDialog'
import './birthdays.css'

const KIND_OPTIONS = [
  { value: 'boys', label: 'الأولاد' },
  { value: 'teachers', label: 'الخدام' },
]

const WINDOW_OPTIONS = [
  { value: 'twoweeks', label: 'خلال أسبوعين' },
  { value: 'month', label: 'هذا الشهر' },
]

const MONTH_OPTIONS = [
  { value: '1', label: 'يناير' },
  { value: '2', label: 'فبراير' },
  { value: '3', label: 'مارس' },
  { value: '4', label: 'أبريل' },
  { value: '5', label: 'مايو' },
  { value: '6', label: 'يونيو' },
  { value: '7', label: 'يوليو' },
  { value: '8', label: 'أغسطس' },
  { value: '9', label: 'سبتمبر' },
  { value: '10', label: 'أكتوبر' },
  { value: '11', label: 'نوفمبر' },
  { value: '12', label: 'ديسمبر' },
]

const monthLabel = (value) => MONTH_OPTIONS.find((m) => m.value === value)?.label

/** "النهاردة" / "بعد 3 أيام" / "فات يومين". */
function countdown(days) {
  if (days === 0) return { kind: 'green', label: 'النهاردة 🎉' }
  if (days > 0) return { kind: 'gold', label: `بعد ${days} يوم` }
  return { kind: 'neutral', label: `فات ${Math.abs(days)} يوم` }
}

/**
 * BirthdaysPage — "أعياد الميلاد".
 *
 * A manager filters servants or boys; a servant only ever sees boys (the
 * backend enforces it too). Every row carries the birthday, the contact
 * buttons, the attendance / mass percentages and the responsible servant.
 */
export default function BirthdaysPage() {
  usePageTitle('أعياد الميلاد')
  const { classes, canPickClass, isServant, isSuperAdmin, allClassesLabel, classLabel, can, user } =
    useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [params] = useSearchParams()
  /** A birthday notification names his class: the page opens already filtered. */
  const linkClassId = params.get('class_id') || ''

  const [kind, setKind] = useState('boys')
  const [window, setWindow] = useState('twoweeks')
  const [month, setMonth] = useState('')
  const [classId, setClassId] = useState(linkClassId)
  const [stage, setStage] = useState('')
  const [competition, setCompetition] = useState(null)

  useEffect(() => {
    if (linkClassId) setClassId(linkClassId)
  }, [linkClassId])

  const kindOptions = isServant ? [KIND_OPTIONS[0]] : KIND_OPTIONS
  const showAll = canPickClass

  // A stage choice narrows the class menu and, with no class picked, applies
  // itself to the whole page: every class of the stage answers at once.
  const visibleClasses = classesForStage(classes, stage)
  const stageIds = stage && !classId ? visibleClasses.map((c) => c.id) : []
  const pickStage = (next) => {
    setStage(next)
    setClassId('')
  }

  const { data, loading, error, refetch } = useQuery(
    () => {
      const params = {
        kind,
        // A chosen month replaces the quick window on the server.
        ...(month ? { month } : { window }),
      }
      if (stageIds.length) {
        return Promise.all(
          stageIds.map((id) => DashboardAPI.birthdays({ ...params, class_id: id })),
        ).then((results) => ({
          count: results.reduce((sum, r) => sum + r.count, 0),
          items: results
            .flatMap((r) => r.items)
            .sort((a, b) => a.days_until - b.days_until),
        }))
      }
      return DashboardAPI.birthdays({ ...params, ...(classId ? { class_id: classId } : {}) })
    },
    [kind, window, month, classId, stageIds.join(',')],
  )

  const d = data
  const items = d?.items || []

  const scopeLabel = month ? `شهر ${monthLabel(month)}` : window === 'month' ? 'هذا الشهر' : 'خلال أسبوعين'

  const canManageCompetition = can.manageTasks(user)
  const classBoys = classId
    ? items.filter((it) => it.kind === 'boy' && String(it.class_id) === String(classId))
    : []
  const canCreateCompetition = Boolean(
    canManageCompetition && kind === 'boys' && month && classId && classBoys.length,
  )

  const openCompetition = () => {
    if (!canCreateCompetition) return
    const className =
      classes.find((c) => String(c.id) === String(classId))?.name ||
      classBoys[0]?.class_name ||
      classLabel(classId)
    setCompetition({
      classId: Number(classId),
      boyIds: classBoys.map((it) => it.id),
      name: `اعياد ميلاد فصل ${className} لشهر ${month}`,
      note: `عدد الأولاد: ${classBoys.length}`,
    })
  }

  const createCompetition = async (name, value) => {
    if (!competition) return
    try {
      const res = await DashboardAPI.createCompetition({
        kind: 'birthday',
        class_id: competition.classId,
        task_name: name,
        value,
        boy_ids: competition.boyIds,
      })
      toast.success(`تمت إضافة المسابقة وتسجيل ${res.registered} ولد.`)
      setCompetition(null)
      navigate(`/tasks/${res.task_id}`)
    } catch (err) {
      toast.error(err?.message || err)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="page-head__sub">
            {d ? `${d.count} مناسبة · ${scopeLabel}` : 'مواليد قريبين'}
          </div>
        </div>
      </div>

      <Toolbar>
        <Tabs value={kind} onChange={setKind} options={kindOptions} />
        <Tabs
          value={month ? '' : window}
          onChange={(value) => {
            setMonth('')
            setWindow(value)
          }}
          options={WINDOW_OPTIONS}
        />
        <Select
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="select--plain"
          style={{ minWidth: 150 }}
          aria-label="اختيار الشهر"
        >
          <option value="">كل الشهور</option>
          {MONTH_OPTIONS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.value} - {m.label}
            </option>
          ))}
        </Select>
        <ToolbarSpacer />
        {canManageCompetition && kind === 'boys' && classId && month && (
          <Button
            variant="primary"
            size="sm"
            disabled={!canCreateCompetition}
            title={canCreateCompetition ? '' : 'مفيش أولاد مواليد في الشهر ده'}
            onClick={openCompetition}
          >
            إنشاء مسابقة
          </Button>
        )}
        {classes.length > 1 && (
          <div className="stage-filters">
            <Select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="select--plain"
              aria-label="اختيار الفصل"
              searchable
              searchPlaceholder="ابحث باسم الفصل..."
            >
              {showAll && (
                <option value="">{stage ? `كل ${stageLabel(stage)}` : allClassesLabel}</option>
              )}
              {visibleClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            {isSuperAdmin && <StageSelect value={stage} onChange={pickStage} />}
          </div>
        )}
      </Toolbar>

      {loading && !d ? (
        <div style={{ marginTop: 'var(--sp-4)' }}>
          <SkeletonRows rows={5} cols={3} />
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="gift"
          title="مفيش أعياد ميلاد"
          message={
            month
              ? `مفيش مواليد في شهر ${monthLabel(month)}.`
              : window === 'month'
                ? 'مفيش مواليد الشهر ده.'
                : 'مفيش مواليد خلال الفترة دي. جرّب «هذا الشهر» أو اختار شهر.'
          }
          inline
        />
      ) : (
        <div className="bday-list">
          {items.map((it) => {
            const cd = countdown(it.days_until)
            return (
              <article className="bday-card" key={`${it.kind}-${it.id}`}>
                <Avatar name={it.name} size="md" gold={it.kind === 'teacher'} />

                <div className="bday-card__main">
                  <div className="bday-card__name">
                    <span className="truncate">{it.name}</span>
                    {it.kind === 'teacher' && <Badge kind="blue">خادم</Badge>}
                    {it.class_name && <span className="muted small">• {it.class_name}</span>}
                  </div>

                  <div className="bday-card__meta">
                    <span className="bday-card__date">
                      <Icon name="gift" size={15} />
                      {formatDate(it.next_birthday, { withDay: false })}
                    </span>
                    {it.age != null && (
                      <span className="muted small">يكمّل {it.age + 1} سنة</span>
                    )}
                    {it.servant_name && (
                      <span className="muted small">الخادم: {it.servant_name}</span>
                    )}
                  </div>

                  <div className="bday-card__stats">
                    <Badge kind="navy">حضور {formatPercent(it.attendance_percent)}</Badge>
                    <Badge kind="gold">قداس {formatPercent(it.liturgy_percent)}</Badge>
                    <Badge kind={cd.kind}>{cd.label}</Badge>
                  </div>
                </div>

                <ContactActions phone={it.phone} phone2={it.phone_2} className="bday-card__actions" />
              </article>
            )
          })}
        </div>
      )}

      <CompetitionDialog
        open={Boolean(competition)}
        initialName={competition?.name || ''}
        count={competition?.boyIds?.length || 0}
        note={competition?.note}
        onClose={() => setCompetition(null)}
        onConfirm={createCompetition}
      />
    </>
  )
}
