import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { Button, IconButton } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Badge } from '../../components/ui/Badge'
import { ContactActions } from '../../components/ui/ContactActions'
import { DetailRow, ScorePill } from '../../components/ui/Bits'
import { ErrorState, Loading } from '../../components/ui/States'
import { Icon } from '../../components/ui/Icon'
import { AttendAPI, DashboardAPI, FollowUpAPI, PromotionAPI } from '../../lib/endpoints'
import { calcAge, copticYearLabel, formatDate } from '../../lib/format'
import { BoyNameEdit } from './BoyName'
import { ImagesSection } from '../images/ImagesSection'
import { BoyPhoto } from '../images/BoyPhoto'
import './boy-profile.css'

/** Read-only key/value block — reused by the list, groups and dashboards. */
const hasValue = (value) =>
  value !== null && value !== undefined && String(value).trim() !== '' &&
  String(value).trim() !== '—' && String(value).trim() !== 'string'

export function BoyDetails({ boy, classLabel, showServant = true, servantName }) {
  const age = calcAge(boy.birthDate)
  const servant = servantName || boy.teacherName
  return (
    <div className="details">
      {hasValue(boy.fullName) && <DetailRow label="الاسم">{boy.fullName}</DetailRow>}
      {hasValue(boy.gender) && (
        <DetailRow label="النوع">{boy.gender === 'f' ? 'بنت' : 'ولد'}</DetailRow>
      )}
      {boy.birthDate && (
        <DetailRow label="السن">
          {age !== null ? `${age} سنة` : formatDate(boy.birthDate, { withDay: false })}
        </DetailRow>
      )}
      {hasValue(boy.classId) && (
        <DetailRow label="الفصل">{classLabel ? classLabel(boy.classId) : boy.classId}</DetailRow>
      )}
      {/* The assignment is the amin's; showing it to a servant only invites
          him to wonder why his edit changed it. */}
      {showServant && hasValue(servant) && (
        <DetailRow label="الخادم">{servant}</DetailRow>
      )}
      {hasValue(boy.phone) && (
        <DetailRow label="التليفون">
          <a className="row ltr" style={{ gap: 6, justifyContent: 'flex-end' }} href={`tel:${boy.phone}`}>
            <Icon name="phone" size={14} />
            {boy.phone}
          </a>
        </DetailRow>
      )}
      {hasValue(boy.phone2) && <DetailRow label="تليفون تاني">{boy.phone2}</DetailRow>}
      {hasValue(boy.zone) && <DetailRow label="المنطقة">{boy.zone}</DetailRow>}
      {hasValue(boy.address) && <DetailRow label="العنوان">{boy.address}</DetailRow>}
      {hasValue(boy.note) && <DetailRow label="ملاحظات">{boy.note}</DetailRow>}
      <DetailRow label="حالة">
        {boy.issueFlag ? (
          <Badge kind="red" dot>
            محتاج متابعة
          </Badge>
        ) : (
          <Badge kind="green" dot>
            طبيعي
          </Badge>
        )}
      </DetailRow>
    </div>
  )
}

/**
 * Season attendance strip — green/red squares, one per Friday.
 *
 * `onPick` makes a square a correction, not just a report: «حاضر» with no row
 * behind it takes one, and the row of a Friday he actually missed goes away.
 * A Friday that was never taken (`present === null`) is not offered, because
 * writing him onto it would mark the whole class session as taken.
 */
function SeasonGrid({ fridays = [], editable = false, busyDate = null, onPick }) {
  if (!fridays.length) return <p className="small muted">لسه مفيش حضور مسجّل.</p>

  // Hide the leading weeks that were never taken for this assignment — they
  // belong to the old class/season and only add noise (dashes) to the grid.
  const firstTaken = fridays.findIndex(
    (f) => f.present !== null && f.present !== undefined,
  )
  const visible = firstTaken > 0 ? fridays.slice(firstTaken) : fridays
  if (!visible.length) return <p className="small muted">لسه مفيش حضور مسجّل.</p>

  return (
    <div className="friday-grid">
      {visible.map((f) => {
        const pending = f.present === null || f.present === undefined
        const state = pending ? 'is-pending' : f.present ? 'is-present' : 'is-absent'
        const label = pending ? 'لسه ماتاخدش' : f.present ? 'حاضر' : 'غائب'
        const hint = !editable || pending
          ? ''
          : f.id
            ? '\nدوس عليه علشان تشيل حضوره'
            : '\nدوس عليه علشان تسجله حاضر'
        const title = `${formatDate(f.date)} — ${label}${f.note ? `\n${f.note}` : ''}${hint}`
        const cells = (
          <>
            <span className="friday-cell__date">
              {formatDate(f.date, { withDay: false }).split(' ')[0]}
            </span>
            <span className="friday-cell__mark">{pending ? '—' : f.present ? '✓' : '✕'}</span>
          </>
        )

        if (!editable) {
          return (
            <div key={f.date} className={`friday-cell ${state}`} title={title}>
              {cells}
            </div>
          )
        }

        return (
          <button
            key={f.date}
            type="button"
            className={`friday-cell ${state} ${pending ? '' : 'is-pickable'}`}
            disabled={pending || busyDate !== null}
            title={title}
            onClick={() => onPick(f)}
          >
            {cells}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Past service years for one boy: every year with records, and — once a year
 * is picked — his attendance, liturgy, follow-up notes and tokens for it.
 */
function PastYearsSection({ personId }) {
  const [open, setOpen] = useState(false)
  const [years, setYears] = useState({ data: null, loading: false, error: null })
  const [activeYearId, setActiveYearId] = useState(null)
  const [detail, setDetail] = useState({ data: null, loading: false, error: null })

  const loadYears = async () => {
    setYears({ data: null, loading: true, error: null })
    try {
      setYears({ data: await PromotionAPI.pastYears(), loading: false, error: null })
    } catch (err) {
      setYears({ data: [], loading: false, error: err })
    }
  }

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next && !years.data) loadYears()
  }

  const openYear = async (yearId) => {
    if (activeYearId === yearId) {
      setActiveYearId(null)
      setDetail({ data: null, loading: false, error: null })
      return
    }
    setActiveYearId(yearId)
    setDetail({ data: null, loading: true, error: null })
    try {
      setDetail({ data: await PromotionAPI.pastYear(yearId), loading: false, error: null })
    } catch (err) {
      setDetail({ data: null, loading: false, error: err })
    }
  }

  const row = detail.data?.rows?.find(
    (item) => Number(item.person_id) === Number(personId),
  )

  return (
    <section>
      <h4 className="profile__h">السنوات الماضية</h4>
      <Button
        variant="secondary"
        onClick={toggle}
        icon={<Icon name={open ? 'chevron' : 'eye'} size={16} />}
      >
        السنوات الماضية
      </Button>

      {open && (
        <div className="past-years">
          {years.loading ? (
            <Loading label="جارٍ تحميل السنوات الماضية..." />
          ) : years.error ? (
            <ErrorState error={years.error} onRetry={loadYears} inline />
          ) : (years.data || []).length === 0 ? (
            <p className="small muted">مفيش سنوات ماضية فيها بيانات.</p>
          ) : (
            <>
              <div className="past-years__chips">
                {years.data.map((year) => (
                  <button
                    key={year.id}
                    type="button"
                    className={`past-year${activeYearId === year.id ? ' is-on' : ''}`}
                    onClick={() => openYear(year.id)}
                  >
                    {copticYearLabel(year.name)}
                  </button>
                ))}
              </div>

              {activeYearId != null && (
                <div className="past-year__detail">
                  {detail.loading ? (
                    <Loading label="جارٍ تحميل بيانات السنة..." />
                  ) : detail.error ? (
                    <ErrorState
                      error={detail.error}
                      onRetry={() => openYear(activeYearId)}
                      inline
                    />
                  ) : !row ? (
                    <p className="small muted">مفيش بيانات للولد في السنة دي.</p>
                  ) : (
                    <>
                      <div className="past-stats">
                        <div className="past-stat">
                          <span className="past-stat__label">نسبة حضور الخدمة</span>
                          <span className="past-stat__value">{row.attendance_percent}%</span>
                          <span className="small muted">
                            {row.present} من {row.sessions} يوم اتاخد فيهم غياب
                          </span>
                        </div>
                        <div className="past-stat">
                          <span className="past-stat__label">نسبة القداس</span>
                          <span className="past-stat__value">{row.liturgy_percent}%</span>
                          <span className="small muted">
                            {row.liturgy} من {row.sessions}
                          </span>
                        </div>
                        <div className="past-stat">
                          <span className="past-stat__label">عدد الافتقادات المسجلة</span>
                          <span className="past-stat__value">{row.follow_ups_count}</span>
                        </div>
                        <div className="past-stat">
                          <span className="past-stat__label">الطايو المستلم</span>
                          <span className="past-stat__value">{row.tokens_received}</span>
                        </div>
                      </div>

                      <h5 className="past-notes__h">ملاحظات الافتقاد</h5>
                      {row.notes?.length ? (
                        <ul className="profile__timeline">
                          {row.notes.map((note, i) => (
                            <li key={i}>
                              <span className="profile__dot" />
                              <span className="bold">{formatDate(note.date)}</span>
                              <Badge kind="blue">{followLabel(note.status)}</Badge>
                              {note.note && <span className="small muted">{note.note}</span>}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="small muted">مفيش ملاحظات افتقاد مكتوبة.</p>
                      )}

                      <h5 className="past-notes__h">المسابقات</h5>
                      {row.tasks?.length ? (
                        <ul className="profile__timeline">
                          {row.tasks.map((task) => (
                            <li key={task.id}>
                              <span className="profile__dot" />
                              <span className="bold">{task.task_name || '—'}</span>
                              {task.date && (
                                <Badge kind="blue">
                                  {formatDate(task.date, { withDay: false })}
                                </Badge>
                              )}
                              <span className="xsmall muted">{task.value ?? 0} طايو</span>
                              {task.received ? (
                                <Badge kind="green">استلم الطايو</Badge>
                              ) : (
                                <Badge kind="neutral">لم يستلم</Badge>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="small muted">مفيش مسابقات مسجلة في السنة دي.</p>
                      )}

                      <h5 className="past-notes__h">الرحلات</h5>
                      {row.trips?.length ? (
                        <ul className="profile__timeline">
                          {row.trips.map((trip) => (
                            <li key={trip.id}>
                              <span className="profile__dot" />
                              <span className="bold">{trip.trip_name || '—'}</span>
                              {trip.date && (
                                <Badge kind="blue">
                                  {formatDate(trip.date, { withDay: false })}
                                </Badge>
                              )}
                              <Badge kind="green">حضر</Badge>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="small muted">مفيش رحلات قديمة مسجلة.</p>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * BoyProfileModal — the full drill-down (details + season + follow-ups).
 * Used from Boys, Groups and both dashboards so it exists exactly once.
 * Loads GET /dashboard/boys/{id} for the history.
 */
export function BoyProfileModal({ open, boy, onClose, onChanged }) {
  const { classLabel, isBoy, can, user } = useAuth()
  const toast = useToast()
  const modal = useModal()
  const [busyDate, setBusyDate] = useState(null)

  const { data, loading, error, refetch } = useQuery(
    () => DashboardAPI.boyProfile(boy.assignmentId),
    [boy?.assignmentId],
    { enabled: open && Boolean(boy) },
  )

  if (!boy) return null

  const profile = data
  const personId = boy.personId ?? profile?.boy?.person_id ?? null
  const pct = profile?.percent ?? null
  const canMarkAttendance = !isBoy && can.writeAttendance(user)
  // The backend only lets an amin delete a follow-up row, so the trash can
  // appears for exactly the logins that would not get a 403.
  const canRemoveFollowUp = !isBoy && can.writeDirectory(user)

  /** Re-read the card, then tell whoever opened it that the row changed. */
  const afterWrite = () => {
    refetch()
    onChanged?.()
  }

  const toggleFriday = async (f) => {
    // A saved row is the only thing a Friday can lose; a missing one is added.
    if (f.id) {
      const sure = await modal.confirm({
        title: 'تشيل حضور الاجتماع؟',
        message: `${boy.fullName} — ${formatDate(f.date)}`,
        confirmLabel: 'شيل الحضور',
      })
      if (!sure) return
    }
    setBusyDate(f.date)
    try {
      if (f.id) {
        await AttendAPI.remove(f.id)
      } else {
        await AttendAPI.saveBulk({ date: f.date, items: [{ assignmentId: boy.assignmentId, present: true }] })
      }
      toast.success(f.id ? 'اتشيل الحضور.' : 'اتسجل حاضر.')
      afterWrite()
    } catch (err) {
      toast.error(err)
    } finally {
      setBusyDate(null)
    }
  }

  const removeFollowUp = async (item) => {
    const sure = await modal.confirm({
      title: 'مسح سجل الافتقاد؟',
      message: `${formatDate(item.action_date)} — ${followLabel(item.status)}`,
    })
    if (!sure) return
    try {
      await FollowUpAPI.remove(item.id)
      toast.success('الافتقاد اتمسح.')
      afterWrite()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={boy.fullName}
      sub={
        profile
          ? `${profile.present} حاضر من ${profile.total} · ${pct !== null ? `${pct}%` : '—'}`
          : classLabel(boy.classId)
      }
      headExtra={
        <div className="row" style={{ gap: 8 }}>
          {boy.latestImageUrl && (
            <BoyPhoto
              url={boy.latestImageUrl}
              note={boy.latestImageNote}
              name={boy.fullName}
            />
          )}
          {pct !== null && (
            <span className="profile-score">
              <ScorePill value={pct} />
            </span>
          )}
          <ContactActions
            phone={boy.phone || profile?.boy?.phone}
            phone2={boy.phone2 || profile?.boy?.phone_2}
          />
          <BoyNameEdit boy={boy} label={`تعديل بيانات ${boy.fullName}`} />
        </div>
      }
      footer={
        <Button variant="secondary" onClick={onClose}>
          إغلاق
        </Button>
      }
    >
      <div className="profile-body">
        {error ? (
          <ErrorState error={error} onRetry={refetch} inline />
        ) : loading ? (
          <Loading label="جارٍ تحميل السجل..." />
        ) : (
          profile && (
            <>
              <section>
                <h4 className="profile__h">
                  جمعات السنة الكنسية
                  <span className="muted xsmall" style={{ fontWeight: 400, marginInlineStart: 6 }}>
                    {profile.season?.present ?? 0} من {profile.season?.total ?? 0}
                  </span>
                </h4>
                {canMarkAttendance && (
                  <p className="xsmall muted profile__hint">
                    دوس على أي جمعة علشان تصلّح حضوره فيها.
                  </p>
                )}
                <SeasonGrid
                  fridays={profile.season?.fridays}
                  editable={canMarkAttendance}
                  busyDate={busyDate}
                  onPick={toggleFriday}
                />
              </section>

              <section>
                <h4 className="profile__h">البيانات</h4>
                <BoyDetails
                  boy={boy}
                  classLabel={classLabel}
                  servantName={profile?.servant_name ?? profile?.boy?.servant_name}
                />
              </section>

              {personId && (
                <section>
                  <h4 className="profile__h">الصور</h4>
                  <ImagesSection
                    kind="person"
                    targetId={personId}
                    accept="image/*"
                    canUpload
                    canDelete={!isBoy && can.managePhotos(user)}
                    addLabel="رفع صور"
                    emptyText="لسه مفيش صور."
                    onChanged={afterWrite}
                  />
                </section>
              )}

              {profile.followups?.length > 0 && (
                <section>
                  <h4 className="profile__h">سجل الافتقاد</h4>
                  <ul className="profile__timeline">
                    {profile.followups.map((f, i) => (
                      <li key={i}>
                        <span className="profile__dot" />
                        <span className="bold">{formatDate(f.action_date)}</span>
                        <Badge kind="blue">{followLabel(f.status)}</Badge>
                        {f.teacherName && (
                          <span className="xsmall muted">{f.teacherName}</span>
                        )}
                        {f.note && <span className="small muted">{f.note}</span>}
                        {canRemoveFollowUp && f.id && (
                          <IconButton
                            icon={<Icon name="trash" size={15} />}
                            label="مسح سجل الافتقاد"
                            danger
                            onClick={() => removeFollowUp(f)}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {profile.tasks?.length > 0 && (
                <section>
                  <h4 className="profile__h">المسابقات</h4>
                  <ul className="profile__timeline">
                    {profile.tasks.map((t) => (
                      <li key={t.id}>
                        <span className="profile__dot" />
                        <span className="bold">{t.task_name || '—'}</span>
                        {t.date && (
                          <Badge kind="blue">{formatDate(t.date, { withDay: false })}</Badge>
                        )}
                        <span className="xsmall muted">{t.value ?? 0} طايو</span>
                        {t.received && <Badge kind="green">استلم الطايو</Badge>}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {profile.trips?.length > 0 && (
                <section>
                  <h4 className="profile__h">الرحلات</h4>
                  <ul className="profile__timeline">
                    {profile.trips.map((t) => (
                      <li key={t.id}>
                        <span className="profile__dot" />
                        <span className="bold">{t.trip_name || '—'}</span>
                        {t.date && (
                          <Badge kind="blue">{formatDate(t.date, { withDay: false })}</Badge>
                        )}
                        <Badge kind="green">حضر</Badge>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {profile.notes?.length > 0 && (
                <section>
                  <h4 className="profile__h">الملاحظات</h4>
                  <ul className="profile__notes">
                    {profile.notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </section>
              )}

              {personId && can.writeDirectory(user) && (
                <PastYearsSection key={personId} personId={personId} />
              )}

            </>
          )
        )}
      </div>
    </Modal>
  )
}

export const followLabel = (status) =>
  ({ call: 'مكالمة', visit: 'زيارة منزل', whatsapp: 'واتساب', no_answer: 'لا يوجد رد', other: 'أخرى' })[
    status
  ] || status
