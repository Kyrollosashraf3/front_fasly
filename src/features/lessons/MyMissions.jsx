import { useMemo } from 'react'
import { Badge } from '../../components/ui/Badge'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { ImageAPI } from '../../lib/endpoints'
import {
  addDaysISO,
  formatDate,
  formatMinutes,
  todayISO,
} from '../../lib/format'
import { useMyMissions } from './useLessons'

const KIND_META = {
  constant: { label: 'ثابتة', badge: 'gold' },
  dynamic: { label: 'متحركة', badge: 'navy' },
  once: { label: 'مرة واحدة', badge: 'blue' },
}

/** «مهامي» — the servant's own lessons for the next 30 days. */
export default function MyMissions() {
  const from = todayISO()
  const to = addDaysISO(from, 30)
  const missions = useMyMissions(from, to)

  const days = useMemo(() => {
    const map = new Map()
    for (const item of missions.data || []) {
      const list = map.get(item.date) || []
      list.push(item)
      map.set(item.date, list)
    }
    return [...map.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  }, [missions.data])

  if (missions.loading && !missions.data) return <SkeletonRows rows={5} cols={3} />
  if (missions.error) return <ErrorState error={missions.error} onRetry={missions.refetch} />

  if (days.length === 0) {
    return (
      <EmptyState
        icon="calendar"
        title="مفيش مهام عليك دلوقتي"
        message="لما أمين الفصل يوزّعك على فقرة، هتلاقيها هنا."
      />
    )
  }

  return (
    <div className="lessons-stack">
      {days.map(([date, items]) => (
        <section className="lessons-day" key={date}>
          <h3 className="lessons-day__title">
            <span dir="ltr">{formatDate(date)}</span>
          </h3>
          <div className="lessons-cards">
            {items.map((item) => {
              const meta = KIND_META[item.kind] || KIND_META.dynamic
              return (
                <article className="lessons-card lesson-kind-mission" key={item.missionId}>
                  <div className="lessons-card__head">
                    <div className="lessons-card__main">
                      <div className="lessons-card__badges">
                        <Badge kind={meta.badge}>{meta.label}</Badge>
                        {item.className && <Badge kind="neutral">{item.className}</Badge>}
                      </div>
                      <div className="lessons-card__title">{item.address}</div>
                      <div className="lessons-card__sub">
                        {item.type}
                        {item.minutes ? ` · ${formatMinutes(item.minutes)}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="lessons-card__servants">
                    {item.coServants.length > 0 ? (
                      <>
                        <span className="muted small">معاك:</span>
                        {item.coServants.map((name) => (
                          <span className="lessons-servant" key={name}>
                            {name}
                          </span>
                        ))}
                      </>
                    ) : (
                      <span className="muted small">لوحدك في الفقرة دي.</span>
                    )}
                  </div>
                  {item.files?.length > 0 && (
                    <div className="lessons-card__files">
                      <span className="muted small">ملفات الفقرة:</span>
                      {item.files.map((file) => (
                        <span className="lessons-filewrap" key={file.id}>
                          <button
                            type="button"
                            className="lessons-filechip"
                            title={file.note || 'نزّل الملف'}
                            onClick={() => ImageAPI.download(file)}
                          >
                            <Icon name="note" size={14} />
                            <span dir="ltr">{file.fileName}</span>
                            <Icon name="download" size={13} />
                          </button>
                          {file.note && (
                            <span className="xsmall muted">{file.note}</span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
