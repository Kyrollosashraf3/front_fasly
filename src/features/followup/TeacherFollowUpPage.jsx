import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../context/TitleContext'
import { useToast } from '../../context/ToastContext'
import { useClassScope, useDebounced, useQuery } from '../../hooks'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { ClassFilter } from '../../components/ui/ClassFilter'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Input, SearchInput } from '../../components/ui/Field'
import { Table } from '../../components/ui/Table'
import { Tabs, Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import { ContactActions } from '../../components/ui/ContactActions'
import { Icon } from '../../components/ui/Icon'
import { TeacherFollowUpAPI, TeacherAPI } from '../../lib/endpoints'
import { formatDate, todayISO } from '../../lib/format'
import { TeacherLocationActions } from '../teachers/TeacherLocationActions'
import { FollowUpTypeToggle } from './FollowUpTypeToggle'
import { KIND, STATUS_OPTIONS } from './constants'
import { TeacherFollowUpLogModal } from './TeacherFollowUpLogModal'
import './followup.css'

const statusLabel = (value) => STATUS_OPTIONS.find((option) => option.value === value)?.label || value

export default function TeacherFollowUpPage({ onTypeChange }) {
  const { classLabel, can, user, myTeacherAssignmentId, isServant } = useAuth()
  const scope = useClassScope()
  const toast = useToast()
  const [date, setDate] = useState(todayISO())
  const [historyDate, setHistoryDate] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [activeTeacher, setActiveTeacher] = useState(null)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const query = useDebounced(search, 200)

  const classId = scope.routeClassId || (scope.multi ? scope.picked : scope.firstClassId)
  const classParams = classId ? { classId: Number(classId) } : {}
  const { data, loading, error, refetch } = useQuery(
    async () => {
      const [teachers, todays, history] = await Promise.all([
        TeacherAPI.list(classParams),
        TeacherFollowUpAPI.list({ ...classParams, date }),
        TeacherFollowUpAPI.list({
          ...classParams,
          ...(historyDate ? { date: historyDate } : {}),
        }),
      ])
      return { teachers, todays, history }
    },
    [classId, date, historyDate],
  )

  const latestToday = useMemo(() => {
    const map = new Map()
    for (const record of data?.todays || []) {
      if (!map.has(record.boyAssignmentId)) map.set(record.boyAssignmentId, record)
    }
    return map
  }, [data?.todays])

  const rows = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase()
    const myPersonId = user?.person_id ?? user?.personId ?? null
    return (data?.teachers || []).filter((teacher) => {
      // A servant follows himself up only; managers see the whole list.
      if (isServant) {
        const mine =
          (myTeacherAssignmentId &&
            String(teacher.assignmentId) === String(myTeacherAssignmentId)) ||
          (myPersonId && String(teacher.personId) === String(myPersonId))
        if (!mine) return false
      }
      const matchesName = !normalized || teacher.fullName.toLocaleLowerCase().includes(normalized)
      const visited = latestToday.has(teacher.assignmentId)
      return matchesName && (status === 'all' || (status === 'done' ? visited : !visited))
    })
  }, [data?.teachers, latestToday, query, status, isServant, user, myTeacherAssignmentId])

  const allClassesLabel = user?.role === 'general_admin' ? 'فصول المرحلة' : 'كل الفصول'
  const nameOfTeacher = (assignmentId) =>
    data?.teachers?.find((teacher) => String(teacher.assignmentId) === String(assignmentId))
      ?.fullName || (assignmentId ? `خادم #${assignmentId}` : '—')

  const log = async (teacher, values) => {
    setSaving(true)
    try {
      const body = {
        status: values.status,
        action_date: values.action_date,
        note: values.note || null,
      }
      const myAssignmentId = myTeacherAssignmentId || (isServant ? teacher.assignmentId : null)
      if (values.existing) await TeacherFollowUpAPI.update(values.existing.id, body)
      else
        await TeacherFollowUpAPI.create({
          ...body,
          teacherAssignmentId: myAssignmentId,
          boyAssignmentId: teacher.assignmentId,
          subjectTeacherAssignmentId: teacher.assignmentId,
        })
      toast.success(values.existing ? 'تم تعديل الافتقاد.' : 'تم تسجيل افتقاد الخادم.')
      refetch()
      return true
    } catch (err) {
      toast.error(err.message)
      return false
    } finally {
      setSaving(false)
    }
  }

  const openNewLog = (teacher) => {
    setEditing(null)
    setActiveTeacher(teacher)
  }
  const openEditLog = (teacher, record) => {
    setEditing(record)
    setActiveTeacher(teacher)
  }
  const closeLog = () => {
    setActiveTeacher(null)
    setEditing(null)
  }

  const remove = async (record) => {
    if (!window.confirm('هل تريد حذف سجل الافتقاد؟')) return
    try {
      await TeacherFollowUpAPI.remove(record.id)
      toast.success('تم حذف السجل.')
      refetch()
    } catch (err) {
      toast.error(err.message)
    }
  }

  const historyColumns = [
    { key: 'action_date', label: 'التاريخ', width: 130, mobile: 'التاريخ', render: (row) => formatDate(row.action_date, { withDay: false }) },
    { key: 'boyAssignmentId', label: 'الخادم', mobile: 'الخادم', render: (row) => nameOfTeacher(row.boyAssignmentId) },
    { key: 'status', label: 'الطريقة', width: 130, mobile: 'الطريقة', render: (row) => <Badge kind={KIND[row.status] || 'neutral'}>{statusLabel(row.status)}</Badge> },
    { key: 'note', label: 'الملاحظات', mobile: 'الملاحظات', render: (row) => row.note || <span className="muted xsmall">—</span> },
    {
      key: 'actions',
      label: '',
      width: 90,
      align: 'end',
      mobile: '',
      sortable: false,
      render: (row) => {
        const teacher = data?.teachers?.find(
          (item) => String(item.assignmentId) === String(row.boyAssignmentId),
        )
        if (!teacher || !can.writeDirectory(user)) return null
        return (
          <div className="table__actions">
            <IconButton
              icon={<Icon name="edit" size={15} />}
              label="تعديل"
              onClick={() => openEditLog(teacher, row)}
            />
            <IconButton
              icon={<Icon name="trash" size={15} />}
              label="حذف"
              danger
              onClick={() => remove(row)}
            />
          </div>
        )
      },
    },
  ]

  const title = classId ? `افتقاد الخدام — ${classLabel(classId)}` : 'افتقاد الخدام'
  usePageTitle(title)

  return (
    <>
      <div className="page-head">
        <div>
          <nav className="page-head__crumb">
            <a href="#/">الرئيسية</a>
            <span aria-hidden="true">/</span>
            <span>افتقاد الخدام</span>
          </nav>
          <div className="page-head__sub">
            {formatDate(date)} · {latestToday.size} من {data?.teachers?.length || 0} اتسجلوا
          </div>
        </div>
        <Link
          className="btn btn-secondary"
          to={`/visit-map?person_type=teachers${classId ? `&class_id=${classId}` : ''}`}
        >
          <Icon name="navigate" size={15} />
          خريطة الخدام
        </Link>
      </div>

      <FollowUpTypeToggle value="teachers" onChange={onTypeChange} />

      {scope.multi && !scope.routeClassId && (
        <Toolbar className="toolbar--static">
          <ClassFilter
            value={classId || ''}
            onChange={scope.setPicked}
            classes={scope.classes}
            allLabel={allClassesLabel}
          />
          <ToolbarSpacer />
        </Toolbar>
      )}

      <Toolbar className="toolbar--scroll">
        <label className="row small bold" style={{ gap: 8 }}>
          <Icon name="calendar" size={16} />
          <Input
            type="date"
            value={date}
            max={todayISO()}
            onChange={(event) => setDate(event.target.value)}
            style={{ width: 160 }}
          />
        </label>
        <SearchInput value={search} onChange={setSearch} placeholder="ابحث باسم الخادم..." />
        <Tabs
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: 'الكل', count: data?.teachers?.length || 0 },
            { value: 'todo', label: 'المتبقي', count: (data?.teachers?.length || 0) - latestToday.size },
            { value: 'done', label: 'المتسجل', count: latestToday.size },
          ]}
        />
        <ToolbarSpacer />
      </Toolbar>

      <div style={{ marginTop: 'var(--sp-4)' }}>
        {loading ? (
          <SkeletonRows rows={6} cols={4} />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon="servant"
            title={data?.teachers?.length ? 'لا توجد نتائج' : 'لا يوجد خدام'}
            message="جرّب تغيير البحث أو الفصل."
          />
        ) : (
          <ul className="fu-list">
            {rows.map((teacher) => {
              const entry = latestToday.get(teacher.assignmentId)
              return (
                <li key={teacher.assignmentId} className={`fu-row${entry ? ' is-logged' : ''}`}>
                  <div className="fu-row__who">
                    <strong>{teacher.fullName}</strong>
                    <TeacherLocationActions teacher={teacher} onSaved={refetch} />
                    <ContactActions phone={teacher.phone} phone2={teacher.phone2} />
                    <span className="xsmall muted">
                      {teacher.classId ? classLabel(teacher.classId) : 'بدون فصل'}
                    </span>
                  </div>
                  <div className="fu-row__log">
                    {entry ? (
                      <button
                        type="button"
                        className="fu-log"
                        onClick={() => openEditLog(teacher, entry)}
                        title="تعديل افتقاد الخادم"
                      >
                        <Icon name="edit" size={14} />
                        <Badge kind={KIND[entry.status] || 'neutral'}>{statusLabel(entry.status)}</Badge>
                        <span className="xsmall muted">{formatDate(entry.action_date, { withDay: false })}</span>
                      </button>
                    ) : (
                      <span className="xsmall muted">لسه ماتسجلش افتقاد</span>
                    )}
                  </div>
                  <div className="fu-row__actions">
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<Icon name="heart" size={14} />}
                      onClick={() => openNewLog(teacher)}
                    >
                      تسجيل افتقاد
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="section-title" style={{ marginTop: 'var(--sp-6)' }}>السجل السابق</div>
      <Toolbar className="toolbar--static">
        <label className="row small bold" style={{ gap: 8 }}>
          <Icon name="filter" size={15} />
          <Input
            type="date"
            value={historyDate}
            onChange={(event) => setHistoryDate(event.target.value)}
            style={{ width: 160 }}
          />
        </label>
        {historyDate && (
          <Button variant="ghost" size="sm" onClick={() => setHistoryDate('')}>
            مسح الفلتر
          </Button>
        )}
        <ToolbarSpacer />
        <span className="small muted">{data?.history?.length ?? 0} سجل</span>
      </Toolbar>
      <div style={{ marginTop: 'var(--sp-3)' }}>
        {(data?.history || []).length === 0 ? (
          <EmptyState icon="heart" title="لا يوجد سجل" message="لسه مفيش افتقادات خدام مسجّلة." inline />
        ) : (
          <Table columns={historyColumns} rows={data.history.slice(0, 50)} rowKey={(row) => row.id} stackOnMobile compact />
        )}
      </div>

      <TeacherFollowUpLogModal
        open={Boolean(activeTeacher)}
        teacher={activeTeacher}
        existing={editing}
        defaultDate={date}
        saving={saving}
        onSave={log}
        onClose={closeLog}
      />
    </>
  )
}
