import { ContactActions } from '../../../components/ui/ContactActions'
import { Select } from '../../../components/ui/Field'
import { EmptyState, ErrorState, SkeletonRows } from '../../../components/ui/States'
import { formatDate } from '../../../lib/format'
import { DashSection } from '../parts'

/** Servants absent on a chosen day (today or the last Friday). */
export function AbsentServantsList({
  servants,
  date,
  mode,
  onModeChange,
  hasSession,
  loading,
  error,
  onRetry,
  classLabel,
  singleClass,
}) {
  return (
    <DashSection
      title="سجل الغياب"
      hint={`الخدام اللي كانوا غايبين في ${formatDate(date)} — كلّمهم واطمن عليهم.`}
      control={
        <Select
          value={mode}
          onChange={(e) => onModeChange(e.target.value)}
          style={{ width: 160 }}
          aria-label="يوم الغياب"
        >
          <option value="last_friday">آخر جمعة</option>
          <option value="today">تاريخ اليوم</option>
        </Select>
      }
    >
      {loading ? (
        <SkeletonRows rows={3} cols={2} />
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : servants.length === 0 ? (
        <EmptyState
          inline
          icon={hasSession ? 'check' : 'calendar'}
          title={hasSession ? 'مفيش غياب' : 'لا توجد متابعة'}
          message={
            hasSession
              ? 'كل الخدام حضروا في اليوم المختار.'
              : 'لسه مفيش متابعة خدام مسجلة في اليوم المختار.'
          }
        />
      ) : (
        <div className="name-list name-list--boys">
          {servants.map((s) => (
            <div className="boy-card" key={s.teacher_id}>
              <div className="boy-card__main">
                <strong className="truncate" title={s.teacher_name}>
                  {s.teacher_name}
                </strong>
              </div>
              {!singleClass && (
                <span className="xsmall muted truncate">{classLabel(s.class_id)}</span>
              )}
              <div className="boy-card__actions">
                <ContactActions
                  phone={s.phone}
                  phone2={s.phone_2}
                  className="boy-card__contact boy-card__contact--end"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </DashSection>
  )
}
