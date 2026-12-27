/**
 * PerformanceCurve — ranked comparison of the selected servants.
 *
 * The list comes already sorted by the caller (best or worst set, chosen order).
 * Every servant gets a compact row with a rank badge, a filled bar scaled to the
 * highest value and the number beside it, so long Arabic names stay readable
 * instead of being squeezed under a rotated SVG axis.
 */
export function PerformanceCurve({
  items = [],
  metricKey = 'score',
  metricLabel = 'النقاط',
  classLabel,
}) {
  if (!items.length) return null

  const values = items.map((s) => Number(s[metricKey] ?? 0))
  const maxValue = Math.max(1, ...values)

  return (
    <div className="perf-chart" role="img" aria-label={`منحنى ${metricLabel}`}>
      {items.map((s, i) => {
        const value = Number(s[metricKey] ?? 0)
        const width = value > 0 ? Math.max(8, Math.round((value / maxValue) * 100)) : 0
        const isTop = value === maxValue && maxValue > 1
        return (
          <div
            className="perf-row"
            key={s.teacher_id}
            title={`${s.teacher_name} — ${metricLabel}: ${value}${s.score !== undefined ? ` • النقاط ${s.score}` : ''}`}
          >
            <span className={`perf-row__rank${isTop ? ' is-top' : ''}`}>{i + 1}</span>
            <div className="perf-row__body">
              <div className="perf-row__head">
                <span className="perf-row__name">{s.teacher_name}</span>
                {classLabel && s.class_id != null && (
                  <span className="perf-row__class">{classLabel(s.class_id)}</span>
                )}
                <span className={`perf-row__value${isTop ? ' is-top' : ''}`}>{value}</span>
              </div>
              <div className="perf-row__track">
                <span
                  className={`perf-row__bar${isTop ? ' is-top' : ''}`}
                  style={{ width: `${width}%` }}
                />
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
