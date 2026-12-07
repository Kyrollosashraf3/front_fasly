import { useState } from 'react'
import { usePageTitle } from '../../context/TitleContext'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Input, SearchInput } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import { useTeams } from './useTeams'
import './teams.css'

/**
 * TeamsPage — «الفرق»: a class split into named teams.
 *
 * An amin (or above) names the teams and moves boys and servants in and out;
 * a servant only reads. The filter lives in `useTeamFilter` and is reused by
 * الشعب / الحضور / الافتقاد.
 */
export default function TeamsPage() {
  usePageTitle('الفرق')

  const {
    classes,
    canWrite,
    classId,
    setClassId,
    teams,
    peopleCount,
    loading,
    error,
    refetch,
    busyId,
    candidatesFor,
    createTeam,
    renameTeam,
    removeTeam,
    addMember,
    removeMember,
  } = useTeams()

  const [query, setQuery] = useState('')
  const [dialog, setDialog] = useState(null) // {mode:'create'} | {mode:'rename', team}
  const [name, setName] = useState('')

  const openCreate = () => {
    setName('')
    setDialog({ mode: 'create' })
  }

  const openRename = (team) => {
    setName(team.name)
    setDialog({ mode: 'rename', team })
  }

  const closeDialog = () => setDialog(null)

  const submit = async (event) => {
    event.preventDefault()
    const wanted = name.trim()
    if (!wanted) return
    const ok =
      dialog?.mode === 'rename'
        ? await renameTeam(dialog.team, wanted)
        : await createTeam(wanted)
    if (ok) closeDialog()
  }

  const search = query.trim()
  const visible = search ? teams.filter((team) => team.name.includes(search)) : teams
  const inTeams = teams.reduce((sum, team) => sum + team.members.length, 0)

  return (
    <>
      <div className="page-head">
        <div>
          <div className="page-head__sub">
            {teams.length} فريق · {inTeams} عضو من {peopleCount} في الفصل
            {!canWrite ? ' — عرض فقط' : ''}
          </div>
        </div>
        {canWrite && (
          <Button variant="primary" icon={<Icon name="plus" size={16} />} onClick={openCreate}>
            فريق جديد
          </Button>
        )}
      </div>

      <Toolbar className="toolbar--scroll">
        {classes.length > 1 && (
          <SearchSelect
            value={classId}
            onChange={setClassId}
            options={classes.map((c) => ({ value: String(c.id), label: c.name }))}
            placeholder="اختار الفصل"
            searchPlaceholder="ابحث باسم الفصل..."
            ariaLabel="اختيار الفصل"
            style={{ minWidth: 185 }}
          />
        )}
        <SearchInput value={query} onChange={setQuery} placeholder="ابحث باسم الفريق..." />
        <ToolbarSpacer />
        <Badge kind={canWrite ? 'navy' : 'neutral'}>
          {canWrite ? 'تعديل متاح' : 'الخادم يشوف بس'}
        </Badge>
      </Toolbar>

      <div className="teams-board">
        {loading && !teams.length ? (
          <SkeletonRows rows={4} cols={3} />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon="groups"
            title={teams.length ? 'لا توجد نتائج' : 'مفيش فرق لسه'}
            message={
              teams.length
                ? 'جرّب اسم فريق تاني.'
                : canWrite
                  ? 'اعمل فريق باسمه، وبعدها ضيف الأولاد والخدام.'
                  : 'الفرق اللي الأمين يعملها هتظهر هنا.'
            }
            action={
              canWrite && !teams.length ? (
                <Button variant="primary" icon={<Icon name="plus" size={16} />} onClick={openCreate}>
                  فريق جديد
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="teams-grid">
            {visible.map((team) => {
              const boys = team.members.filter((member) => member.memberType === 'boy')
              const servants = team.members.filter((member) => member.memberType === 'teacher')
              const candidates = canWrite ? candidatesFor(team) : []
              return (
                <section key={team.teamId} className="teams-card card">
                  <header className="teams-card__head">
                    <div>
                      <h3 className="teams-card__name">{team.name}</h3>
                      <span className="teams-card__meta">
                        {boys.length} ولد · {servants.length} خادم
                      </span>
                    </div>
                    {canWrite && (
                      <div className="teams-card__actions">
                        <button
                          type="button"
                          className="teams-card__btn"
                          aria-label={`تغيير اسم فريق ${team.name}`}
                          title="تغيير الاسم"
                          disabled={busyId != null}
                          onClick={() => openRename(team)}
                        >
                          <Icon name="edit" size={14} />
                        </button>
                        <button
                          type="button"
                          className="teams-card__btn teams-card__btn--danger"
                          aria-label={`حذف فريق ${team.name}`}
                          title="حذف الفريق"
                          disabled={busyId != null}
                          onClick={() => removeTeam(team)}
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                    )}
                  </header>

                  <div className="teams-card__group">
                    <span className="teams-card__label">أولاد</span>
                    <div className="teams-chips">
                      {boys.length === 0 && <span className="teams-card__empty">مفيش أولاد</span>}
                      {boys.map((member) => (
                        <span key={member.id} className="teams-chip teams-chip--boy">
                          {member.fullName}
                          {canWrite && (
                            <button
                              type="button"
                              className="teams-chip__x"
                              aria-label={`إزالة ${member.fullName}`}
                              disabled={busyId != null}
                              onClick={() => removeMember(team, member)}
                            >
                              ✕
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="teams-card__group">
                    <span className="teams-card__label">خدام</span>
                    <div className="teams-chips">
                      {servants.length === 0 && <span className="teams-card__empty">مفيش خدام</span>}
                      {servants.map((member) => (
                        <span key={member.id} className="teams-chip teams-chip--servant">
                          {member.fullName}
                          {canWrite && (
                            <button
                              type="button"
                              className="teams-chip__x"
                              aria-label={`إزالة ${member.fullName}`}
                              disabled={busyId != null}
                              onClick={() => removeMember(team, member)}
                            >
                              ✕
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>

                  {canWrite && (
                    <SearchSelect
                      value=""
                      onChange={(assignmentId) => addMember(team, assignmentId)}
                      options={candidates}
                      placeholder="ضيف ولد أو خادم للفريق"
                      searchPlaceholder="اكتب اسم الولد أو الخادم..."
                      ariaLabel={`إضافة عضو لفريق ${team.name}`}
                      clearable={false}
                      disabled={busyId != null || !candidates.length}
                    />
                  )}
                </section>
              )
            })}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(dialog)}
        size="sm"
        title={dialog?.mode === 'rename' ? 'تغيير اسم الفريق' : 'فريق جديد'}
        sub={dialog?.mode === 'rename' ? dialog.team?.name : 'الاسم بيظهر في فلاتر الشعب والحضور والافتقاد'}
        onClose={closeDialog}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={closeDialog}>
              إلغاء
            </button>
            <button
              type="submit"
              form="team-name-form"
              className="btn btn-primary"
              disabled={!name.trim() || busyId != null}
            >
              حفظ
            </button>
          </>
        }
      >
        <form id="team-name-form" onSubmit={submit}>
          <div className="field">
            <label className="field__label" htmlFor="team-name">
              اسم الفريق
            </label>
            <Input
              id="team-name"
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: فريق مار مرقس"
            />
          </div>
        </form>
      </Modal>
    </>
  )
}
