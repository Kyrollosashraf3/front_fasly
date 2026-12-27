import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ClassFilter } from '../../components/ui/ClassFilter'
import { SearchInput, Select } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { StageSelect } from '../../components/ui/StageSelect'
import { TeamFilter } from '../../components/ui/TeamFilter'
import { Table } from '../../components/ui/Table'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../context/TitleContext'
import { useQuery } from '../../hooks'
import {
  isCurrentYearRow,
  loadDirectory,
  PersonImportAPI,
} from '../../lib/endpoints'
import { ROLES, ROLE_BADGE_KIND, ROLE_LABELS } from '../../lib/roles'
import { normalizeSearch } from '../../lib/search'
import { classesForStage, stageLabel } from '../../lib/stages'
import { AssignmentDialog } from './AssignmentDialog'
import { PersonImportDialog } from './PersonImportDialog'
import { BoyPhoto } from '../images/BoyPhoto'
import { useTeamFilter } from '../teams/useTeamFilter'
import './people.css'

const FILTERS = [
  { value: 'all', label: 'الكل' },
  { value: 'boys', label: 'أولاد' },
  { value: 'servants', label: 'خدام' },
  { value: 'amaneen', label: 'أمناء' },
  { value: 'inventory', label: 'وسايل' },
  { value: 'assistants', label: 'سكرتارية' },
  { value: 'fathers', label: 'آباء كهنة' },
  { value: 'unassigned', label: 'بدون دور' },
]

//: الأدوار اللي بتخدم الكنيسة كلها مش فصل واحد — تظهر للأمين الكنيسة والأدمن بس.
//: «بدون دور» كمان هنا: الشخص اللي ملوش تعيين مش تابع لأي فصل.
const CHURCH_WIDE_FILTERS = [
  'amaneen',
  'inventory',
  'assistants',
  'fathers',
  'unassigned',
]

const AMANEEN = ['admin', 'general_admin', 'abona']

/** One human matches a filter through any of his assignments. */
function inFilter(person, filter) {
  const roles = person.assignments.map((row) => row.roleName)
  if (filter === 'boys') return roles.includes('user')
  if (filter === 'servants') return roles.includes('teacher')
  if (filter === 'amaneen') return roles.some((role) => AMANEEN.includes(role))
  if (filter === 'inventory') return roles.includes('inventory_assistant')
  if (filter === 'assistants') return roles.includes('assistant')
  if (filter === 'fathers') return roles.includes('abona')
  // مستورد من إكسيل أو اتعمل من حجز اعتراف ولسه مالوش تعيين.
  if (filter === 'unassigned') return person.assignments.length === 0
  return true
}

/**
 * PeoplePage — «الشعب» for the church-wide logins, «ولادي» for everyone else.
 *
 * One row per *human*, never per assignment: a person who is a boy in تالتة
 * and a servant in أولى is one line with two badges, so he can never appear
 * twice in the directory.
 *
 * What the screen offers follows the login:
 *   - super admin / abona: the whole church, cut by مرحلة and فصل, with every
 *     role filter.
 *   - class amin / stage amin: «ولادي» (the boys he answers for) and a
 *     «خدامي» switch for the servants of his class or stage.
 *   - servant: his class's boys only.
 */
export default function PeoplePage() {
  const { can, user, classes = [], currentRole, currentYear } = useAuth()
  const navigate = useNavigate()

  const churchWide =
    currentRole === ROLES.SUPER_ADMIN || currentRole === ROLES.ABONA
  const amin = currentRole === ROLES.ADMIN || currentRole === ROLES.GENERAL_ADMIN
  const servant = currentRole === ROLES.TEACHER
  const label = churchWide ? 'الشعب' : 'ولادي'

  usePageTitle(label)

  const [filter, setFilter] = useState(servant || amin ? 'boys' : 'all')
  const [stage, setStage] = useState('')
  const [classId, setClassId] = useState('')
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState([])
  const [dialog, setDialog] = useState(null)
  const [importOpen, setImportOpen] = useState(false)
  const [version, setVersion] = useState(0)

  const manager = can.writeDirectory(user)
  // Adding a person is every servant's job, not only the amin's: he writes the
  // person and his assignment together. Import/bulk stay amin-level.
  const canAddPerson = can.writeBoys(user)
  const { data, loading, error, refetch } = useQuery(
    () => loadDirectory({ force: true }),
    [version],
  )

  const people = useMemo(() => {
    if (!data) return []
    const rows = []
    const seen = new Set()
    for (const [personId, assignments] of data.byPerson.entries()) {
      const person = data.personById.get(personId)
      if (!person) continue
      // Only roles tied to a class of the current academic year count this year;
      // an old-year assignment is shown as «بدون دور» for the new year.
      const active = assignments.filter(
        (row) => row.isActive && isCurrentYearRow(row, data.classById),
      )
      seen.add(personId)
      rows.push({ ...person, assignments: active })
    }
    // A person the directory knows but has no role in the current year still
    // belongs in the list as «بدون دور».
    for (const [personId, person] of data.personById.entries()) {
      if (seen.has(personId)) continue
      rows.push({ ...person, assignments: [] })
    }
    return rows.sort((a, b) => String(a.fullName).localeCompare(String(b.fullName), 'ar'))
  }, [data, currentYear])

  // A servant's whole screen is his class's boys; an amin picks boys/servants.
  const effectiveFilter = servant ? 'boys' : filter

  const chips = useMemo(() => {
    if (churchWide) return FILTERS
    if (amin) return FILTERS.filter((item) => !CHURCH_WIDE_FILTERS.includes(item.value))
    return []
  }, [churchWide, amin])

  const visibleClasses = useMemo(
    () => classesForStage(classes, stage),
    [classes, stage],
  )

  // Teams belong to one class: the picker only appears once a single class is
  // known (the chosen one, or the only class this login has).
  const teamClassId =
    classId || (!churchWide && classes.length === 1 ? classes[0].id : '')
  const teamFilter = useTeamFilter(teamClassId)

  /** Class ids a filter choice narrows the table to (null = no class cut). */
  const classScope = useMemo(() => {
    if (!churchWide) return null
    if (classId) return new Set([Number(classId)])
    if (stage) return new Set(visibleClasses.map((row) => Number(row.id)))
    return null
  }, [churchWide, classId, stage, visibleClasses])

  const reload = () => {
    setVersion((value) => value + 1)
    refetch()
  }

  const rows = useMemo(() => {
    const needle = normalizeSearch(search)
    return people.filter((person) => {
      if (!inFilter(person, effectiveFilter)) return false
      // شخص بدون دور مش تابع لفصل ولا فريق، فحتى لو فيه فلتر فصل ظاهر
      // بيفضل ظاهر في فلتر «بدون دور» بدل ما يختفي.
      const unfiled = effectiveFilter === 'unassigned'
      if (
        !unfiled &&
        classScope &&
        !person.assignments.some((row) => classScope.has(Number(row.classId)))
      ) {
        return false
      }
      if (
        !unfiled &&
        teamFilter.memberIds &&
        !person.assignments.some((row) =>
          teamFilter.memberIds.has(row.assignmentId),
        )
      ) {
        return false
      }
      if (!needle) return true
      return (
        normalizeSearch(person.fullName).includes(needle) ||
        String(person.phone || '').includes(search.trim())
      )
    })
  }, [people, effectiveFilter, classScope, teamFilter.memberIds, search])

  const togglePicked = (personId) =>
    setPicked((current) =>
      current.includes(personId)
        ? current.filter((id) => id !== personId)
        : [...current, personId],
    )

  const pickedPeople = people.filter((person) => picked.includes(person.personId))

  const columns = [
    ...(manager
      ? [
          {
            key: 'pick',
            label: '',
            sortable: false,
            width: 36,
            render: (person) => (
              <input
                type="checkbox"
                aria-label={`تحديد ${person.fullName}`}
                checked={picked.includes(person.personId)}
                onChange={() => togglePicked(person.personId)}
              />
            ),
          },
        ]
      : []),
    {
      key: 'fullName',
      label: 'الاسم',
      mobile: 'الاسم',
      width: 320,
      render: (person) => (
        <span className="people__name-cell">
          <BoyPhoto
            url={person.latestImageUrl}
            note={person.latestImageNote}
            name={person.fullName}
          />
          <button
            type="button"
            className="people__name"
            onClick={() => navigate(`/people/${person.personId}`)}
          >
            {person.fullName}
          </button>
        </span>
      ),
    },
    {
      key: 'phone',
      label: 'التليفون',
      mobile: 'التليفون',
      render: (person) => (
        <span dir="ltr">{person.phone || <span className="muted">—</span>}</span>
      ),
    },
    {
      key: 'assignments',
      label: 'الأدوار والفصول',
      sortable: false,
      render: (person) => (
        <span className="people__badges">
          {person.assignments.length === 0 && (
            <Badge kind="neutral">بدون دور</Badge>
          )}
          {person.assignments.map((assignment) => (
            <Badge
              key={assignment.assignmentId}
              kind={ROLE_BADGE_KIND[assignment.roleName] || 'neutral'}
              title={
                assignment.className
                  ? `${ROLE_LABELS[assignment.roleName]} — ${assignment.className}`
                  : ROLE_LABELS[assignment.roleName]
              }
            >
              {ROLE_LABELS[assignment.roleName] || assignment.roleName}
              {assignment.className ? ` · ${assignment.className}` : ''}
            </Badge>
          ))}
        </span>
      ),
    },
  ]

  return (
    <>
      <div className="page-head">
        <div />
        <div className="people__head-actions">
          {amin && (
            <Button
              variant="secondary"
              icon={<Icon name="servant" size={16} />}
              onClick={() =>
                setFilter(filter === 'servants' ? 'boys' : 'servants')
              }
            >
              {filter === 'servants' ? 'ولادي' : 'خدامي'}
            </Button>
          )}
          {manager && (
            <>
              <Button
                variant="secondary"
                icon={<Icon name="download" size={16} />}
                onClick={() => PersonImportAPI.template()}
              >
                نموذج Excel
              </Button>
              <Button
                variant="secondary"
                icon={<Icon name="upload" size={16} />}
                onClick={() => setImportOpen(true)}
              >
                رفع Excel
              </Button>
            </>
          )}
          {canAddPerson && (
            <Button
              variant="primary"
              icon={<Icon name="plus" size={16} />}
              onClick={() => navigate('/people/new')}
            >
              إضافة شخص
            </Button>
          )}
        </div>
      </div>

      <div className="people__toolbar">
        {churchWide && (
          <div className="stage-filters">
            <ClassFilter
              value={classId}
              onChange={setClassId}
              classes={visibleClasses}
              allLabel={stage ? `كل ${stageLabel(stage)}` : 'كل الفصول'}
            />
            <StageSelect
              value={stage}
              onChange={(value) => {
                setStage(value)
                setClassId('')
              }}
            />
          </div>
        )}
        <TeamFilter filter={teamFilter} />
        {chips.length > 0 && (
          <Select
            value={effectiveFilter}
            onChange={(event) => setFilter(event.target.value)}
            aria-label="نوع الشخص"
            className="people__role-filter"
          >
            {chips.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
        )}
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="ابحث بالاسم أو التليفون..."
        />
      </div>

      {manager && picked.length > 0 && (
        <div className="people__bulk">
          <span>{picked.length} شخص محدد</span>
          <div className="people__bulk-actions">
            <Button
              variant="primary"
              size="sm"
              icon={<Icon name="plus" size={14} />}
              onClick={() => setDialog({ people: pickedPeople })}
            >
              تعيين جماعي
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setPicked([])}>
              إلغاء التحديد
            </Button>
          </div>
        </div>
      )}

      <div className="people__table">
        {loading && !data ? (
          <SkeletonRows rows={8} cols={4} />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon="boys"
            title={search ? 'لا توجد نتائج' : `${label} لسه فاضية`}
            message={
              search
                ? 'جرّب اسمًا أو رقمًا مختلفًا.'
                : churchWide
                  ? 'أضف شخصًا واحدًا أو ارفع ملف Excel فيه الأدوار والفصول.'
                  : 'الأسماء هتظهر هنا أول ما تتسجل بأدوارها وفصولها.'
            }
            action={
              !search && (canAddPerson || manager) ? (
                <Button
                  variant="primary"
                  icon={<Icon name="plus" size={16} />}
                  onClick={() =>
                    manager ? setImportOpen(true) : navigate('/people/new')
                  }
                >
                  {manager ? 'رفع ملف Excel' : 'إضافة شخص'}
                </Button>
              ) : null
            }
          />
        ) : (
          <Table columns={columns} rows={rows} rowKey={(p) => p.personId} stackOnMobile />
        )}
      </div>

      {dialog && (
        <AssignmentDialog
          people={dialog.people}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setPicked([])
            reload()
          }}
        />
      )}

      {importOpen && (
        <PersonImportDialog
          onClose={() => setImportOpen(false)}
          onSaved={reload}
        />
      )}
    </>
  )
}
