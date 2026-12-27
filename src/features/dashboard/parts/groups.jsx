import { useAuth } from '../../../context/AuthContext'
import { IconButton } from '../../../components/ui/Button'
import { ContactActions } from '../../../components/ui/ContactActions'
import { Icon } from '../../../components/ui/Icon'
import { EmptyState } from '../../../components/ui/States'
import { BoyName } from '../../boys/BoyName'
import { formatShort } from '../../../lib/format'

/**
 * The "class → boys" group lists used by streaks / absentees.
 * Rows carry an extra badge and a "OO" button.
 */
/**
 * Dashboard rows still answer with the legacy keys (`boy_id`, `boy_name`), so
 * every list row is translated to the canonical shape before it is drawn —
 * otherwise the name cell stays empty.
 */
const boyRow = (raw = {}) => ({
  ...raw,
  assignmentId: raw.assignmentId ?? raw.boy_id ?? raw.id ?? null,
  fullName: raw.fullName ?? raw.boy_name ?? raw.person_name ?? '',
  issueFlag: Boolean(raw.issueFlag ?? raw.issue_flag),
})

export function ClassGroups({
  groups = {},
  singleClass = false,
  emptyTitle,
  emptyMsg,
  badge,
  onBoy,
  showContact = false,
  actionLabel = 'ملف',
}) {
  const { classLabel } = useAuth()
  const classes = Object.keys(groups).filter((c) => groups[c]?.length)
  if (!classes.length) {
    return <EmptyState icon="chart" title={emptyTitle} message={emptyMsg} inline />
  }
  const showHead = classes.length > 1 || !singleClass

  return (
    <div className="class-groups">
      {classes.map((c) => (
        <div className="class-group" key={c}>
          {showHead && <h3 className="class-group__title">{classLabel(Number(c))}</h3>}
          <div className="name-list name-list--boys">
            {groups[c].map(boyRow).map((b) => (
              <div className="boy-card" key={b.assignmentId ?? b.boy_id}>
                <div className="boy-card__main">
                  <BoyName
                    boy={b}
                    classId={Number(c)}
                    flag={false}
                    suffix={badge ? badge(b) : null}
                  />
                  {showContact && (
                    <ContactActions
                      phone={b.phone}
                      phone2={b.phone2 ?? b.phone_2}
                      className="boy-card__contact"
                    />
                  )}
                  {onBoy && (
                    <IconButton
                      icon={<Icon name="eye" size={14} />}
                      className="boy-card__open"
                      label={actionLabel || 'ملف'}
                      onClick={() => onBoy?.(b)}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * The "class → servants" group lists used by follow-up coverage / confessions.
 * Rows carry a name, an optional note (count / last date) and a badge.
 * Servants have no drill-down modal, so there is no action button.
 */
export function ServantGroups({
  groups = {},
  singleClass = false,
  emptyTitle,
  emptyMsg,
  badge,
}) {
  const { classLabel } = useAuth()
  const classes = Object.keys(groups).filter((c) => groups[c]?.length)
  if (!classes.length) {
    return <EmptyState icon="servant" title={emptyTitle} message={emptyMsg} inline />
  }
  const showHead = classes.length > 1 || !singleClass

  return (
    <div className="class-groups">
      {classes.map((c) => (
        <div className="class-group" key={c}>
          {showHead && <h3 className="class-group__title">{classLabel(Number(c))}</h3>}
          <div className="name-list">
            {groups[c].map((s) => (
              <div className="name-list__item" key={s.teacher_id}>
                <span className="name-list__main">
                  <strong>{s.teacher_name}</strong>
                  {s.count !== undefined && <span className="muted small">• {s.count} افتقاد</span>}
                  {s.last && <span className="muted small">• آخر {formatShort(s.last)}</span>}
                  {badge ? badge(s) : null}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
