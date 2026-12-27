import { useEffect, useMemo, useState } from 'react'
import { usePageTitle } from '../../context/TitleContext'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Input, Select, SearchInput } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Tabs } from '../../components/ui/Toolbar'
import { useTeams } from './useTeams'
import './teams.css'

/**
 * TeamsPage — «الفرق»: a class split into named teams.
 *
 * The list is a wall of posters, exactly like المسابقات and رحلتي: a poster per
 * team, its name and its head-count, and clicking it opens the team's own page
 * with the boys/servants split. An amin (or above) names, renames, deletes and
 * moves people in and out; a servant only reads.
 */
export default function TeamsPage() {
  usePageTitle('الفرق')

  const {
    classes,
    canPickClass,
    canWrite,
    classId,
    setClassId,
    teams,
    selectedTeam,
    selectTeam,
    peopleCount,
    loading,
    error,
    refetch,
    busyId,
    candidatesFor,
    otherTeamCandidates,
    createTeam,
    renameTeam,
    removeTeam,
    addMember,
    removeMember,
  } = useTeams()

  const [query, setQuery] = useState('')
  const [memberType, setMemberType] = useState('boy')
  const [dialog, setDialog] = useState(null) // {mode:'create'} | {mode:'rename', team}
  const [name, setName] = useState('')
  const [formClassId, setFormClassId] = useState('')
  const [memberQuery, setMemberQuery] = useState('')
  const [showOther, setShowOther] = useState(false)

  useEffect(() => {
    setShowOther(false)
  }, [selectedTeam, memberType])

  const openCreate = () => {
    setName('')
    setFormClassId(classId)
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
        : await createTeam(wanted, formClassId || classId)
    if (ok) closeDialog()
  }

  const search = query.trim()
  const visible = search ? teams.filter((team) => team.name.includes(search)) : teams
  const inTeams = teams.reduce((sum, team) => sum + team.members.length, 0)

  const countsFor = (team) => ({
    boy: team.members.filter((row) => row.memberType === 'boy').length,
    teacher: team.members.filter((row) => row.memberType === 'teacher').length,
  })

  const detailMembers = useMemo(() => {
    if (!selectedTeam) return []
    const wanted = memberType === 'teacher' ? 'teacher' : 'boy'
    return selectedTeam.members
      .filter((row) => row.memberType === wanted)
      .filter((row) => {
        const term = memberQuery.trim()
        return term ? row.fullName.includes(term) : true
      })
  }, [selectedTeam, memberType, memberQuery])

  /* -------------------------------------------------------------- detail */
  if (selectedTeam) {
    const counts = countsFor(selectedTeam)
    const candidates = canWrite ? candidatesFor(selectedTeam, memberType) : []
    const otherCandidates = canWrite ? otherTeamCandidates(selectedTeam, memberType) : []
    return (
      <>
        <div className="page-head teams__head">
          <div>
            <Button
              variant="ghost"
              size="sm"
              className="teams__back"
              onClick={() => {
                selectTeam('')
                setMemberQuery('')
              }}
            >
              <Icon name="chevronStart" size={15} />
              الفرق
            </Button>
          </div>
          {canWrite && (
            <div className="teams__head-actions">
              <Button
                variant="secondary"
                size="sm"
                icon={<Icon name="edit" size={15} />}
                onClick={() => openRename(selectedTeam)}
              >
                تغيير الاسم
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="teams__danger"
                disabled={busyId != null}
                onClick={() => removeTeam(selectedTeam)}
              >
                حذف الفريق
              </Button>
            </div>
          )}
        </div>

        <section className="teams__detail">
          <div className="teams__detail-head">
            <span className="teams__detail-art" aria-hidden="true">
              <Icon name="groups" size={34} />
            </span>
            <div className="teams__detail-text">
              <h2 className="teams__detail-name">{selectedTeam.name}</h2>
              <p className="teams__detail-sub">
                {counts.boy} ولد · {counts.teacher} خادم
              </p>
            </div>
          </div>

          <div className="teams__detail-bar">
            <Tabs
              value={memberType}
              onChange={setMemberType}
              options={[
                { value: 'boy', label: 'أولاد', count: counts.boy },
                { value: 'teacher', label: 'خدام', count: counts.teacher },
              ]}
            />
            <SearchInput
              value={memberQuery}
              onChange={setMemberQuery}
              placeholder="ابحث بالاسم..."
            />
          </div>

          {canWrite && (
            <SearchSelect
              value=""
              onChange={(assignmentId) => addMember(selectedTeam, assignmentId)}
              options={candidates}
              placeholder={
                memberType === 'teacher'
                  ? 'ضيف خادم للفريق'
                  : 'ضيف ولد للفريق'
              }
              searchPlaceholder="اكتب اسمه..."
              ariaLabel="إضافة عضو للفريق"
              clearable={false}
              disabled={busyId != null || !candidates.length}
            />
          )}

          {detailMembers.length === 0 ? (
            <EmptyState
              icon={memberType === 'teacher' ? 'servant' : 'boys'}
              title={memberType === 'teacher' ? 'مفيش خدام' : 'مفيش أولاد'}
              message={
                memberQuery
                  ? 'مفيش عضو مطابق للبحث.'
                  : canWrite
                    ? 'دوس على أي اسم من «باقي الفصل» تحت عشان يبقى في الفريق.'
                    : 'الأعضاء اللي الأمين يضيفهم هيتعرضوا هنا.'
              }
            />
          ) : (
            <ul className="teams__members">
              {detailMembers.map((member) => (
                <li key={member.id} className="teams__member">
                  <span className="teams__member-avatar" aria-hidden="true">
                    {String(member.fullName || '').trim().charAt(0)}
                  </span>
                  <span className="teams__member-name">{member.fullName}</span>
                  <Badge kind={member.memberType === 'teacher' ? 'blue' : 'green'}>
                    {member.memberType === 'teacher' ? 'خادم' : 'ولد'}
                  </Badge>
                  {canWrite && (
                    <button
                      type="button"
                      className="teams__member-x"
                      aria-label={`إزالة ${member.fullName} من الفريق`}
                      disabled={busyId != null}
                      onClick={() => removeMember(selectedTeam, member)}
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {canWrite && (
            <section className="teams__pool">
              <div className="teams__pool-head">
                <span className="teams__pool-name">
                  {memberType === 'teacher'
                    ? 'خدام الفصل الباقيين'
                    : 'أولاد الفصل الباقيين'}
                </span>
                <span className="teams__pool-count">{candidates.length}</span>
              </div>

              {candidates.length ? (
                <>
                  <p className="teams__pool-hint">
                    دوس على أي اسم عشان ينزل الفريق على طول.
                  </p>
                  <div className="teams__candidates">
                    {candidates.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className="teams__candidate"
                        aria-label={`إضافة ${option.label} للفريق`}
                        title={`إضافة ${option.label} للفريق`}
                        disabled={busyId != null}
                        onClick={() => addMember(selectedTeam, option.value)}
                      >
                        <span className="teams__candidate-name">{option.label}</span>
                        <Icon name="plus" size={13} />
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="teams__pool-hint">
                  {memberType === 'teacher'
                    ? 'كل خدام الفصل في فرق.'
                    : 'كل أولاد الفصل في فرق.'}
                </p>
              )}

              {otherCandidates.length > 0 && (
                <div className="teams__other">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm teams__other-toggle"
                    aria-expanded={showOther}
                    onClick={() => setShowOther((v) => !v)}
                  >
                    <Icon name="chevronDown" size={14} style={showOther ? { transform: 'rotate(180deg)' } : undefined} />
                    {showOther
                      ? 'إخفاء الموجودين في فرق تانية'
                      : `عرض الموجودين في فرق تانية (${otherCandidates.length})`}
                  </button>
                  {showOther && (
                    <div className="teams__candidates">
                      {otherCandidates.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className="teams__candidate"
                          aria-label={`إضافة ${option.label} للفريق`}
                          title={`إضافة ${option.label} للفريق`}
                          disabled={busyId != null}
                          onClick={() => addMember(selectedTeam, option.value)}
                        >
                          <span className="teams__candidate-name">{option.label}</span>
                          <Icon name="plus" size={13} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </section>

        <TeamNameDialog
          dialog={dialog}
          name={name}
          setName={setName}
          classes={classes}
          canPickClass={canPickClass}
          formClassId={formClassId}
          setFormClassId={setFormClassId}
          busy={busyId != null}
          onClose={closeDialog}
          onSubmit={submit}
        />
      </>
    )
  }

  /* ---------------------------------------------------------------- list */
  return (
    <>
      <div className="page-head teams__head">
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

      <div className="teams__filterbar">
        {canPickClass && (
          <label className="teams__filter">
            <span className="teams__filter-label">اختر الفصل</span>
            <Select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              aria-label="اختر الفصل"
              searchable
              searchPlaceholder="ابحث باسم الفصل..."
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>
        )}
        <SearchInput value={query} onChange={setQuery} placeholder="ابحث باسم الفريق..." />
        {!canWrite && <Badge kind="neutral">الخادم يشوف بس</Badge>}
      </div>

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
                ? 'اعمل فريق باسمه، وبعدها اضغط عليه وضيف الأولاد والخدام.'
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
        <div className="teams__grid">
          {visible.map((team) => {
            const counts = countsFor(team)
            return (
              <button
                key={team.teamId}
                type="button"
                className="teams__poster"
                onClick={() => {
                  selectTeam(team.teamId)
                  setMemberQuery('')
                  setMemberType('boy')
                }}
                aria-label={`فتح فريق ${team.name}`}
              >
                <span className="teams__poster-art" aria-hidden="true">
                  <Icon name="groups" size={58} />
                </span>
                <span className="teams__poster-name">{team.name}</span>
                <span className="teams__poster-meta">
                  {counts.boy} ولد · {counts.teacher} خادم
                </span>
              </button>
            )
          })}
        </div>
      )}

      <TeamNameDialog
        dialog={dialog}
        name={name}
        setName={setName}
        classes={classes}
        canPickClass={canPickClass}
        formClassId={formClassId}
        setFormClassId={setFormClassId}
        busy={busyId != null}
        onClose={closeDialog}
        onSubmit={submit}
      />
    </>
  )
}

/** The create / rename dialog — one field, plus the class for a multi-class amin. */
function TeamNameDialog({
  dialog,
  name,
  setName,
  classes,
  canPickClass,
  formClassId,
  setFormClassId,
  busy,
  onClose,
  onSubmit,
}) {
  const creating = dialog?.mode === 'create'
  return (
    <Modal
      open={Boolean(dialog)}
      size="sm"
      title={creating ? 'فريق جديد' : 'تغيير اسم الفريق'}
      sub={creating ? 'الاسم بيظهر في فلاتر الشعب والحضور والافتقاد' : dialog?.team?.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            إلغاء
          </button>
          <button
            type="submit"
            form="team-name-form"
            className="btn btn-primary"
            disabled={!name.trim() || busy}
          >
            حفظ
          </button>
        </>
      }
    >
      <form id="team-name-form" className="teams__form" onSubmit={onSubmit}>
        {creating && canPickClass && (
          <div className="field">
            <label className="field__label" htmlFor="team-class">
              الفصل
            </label>
            <Select
              id="team-class"
              value={formClassId}
              onChange={(e) => setFormClassId(e.target.value)}
              required
              searchable
              searchPlaceholder="ابحث باسم الفصل..."
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        )}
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
  )
}
