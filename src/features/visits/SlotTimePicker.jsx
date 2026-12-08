import { Fragment } from 'react'
import { formatTime, minutesToTime, timeToMinutes } from '../../lib/format'

const clock = (value) => String(value ?? '').slice(0, 5)

/**
 * Start times that fit inside each available window for the chosen duration.
 * Only fitting times are rendered — an unfitting time is not a disabled chip,
 * it does not exist. `includeTime` keeps the current appointment selectable
 * while a request is being rescheduled (its own slot is already busy).
 */
export default function SlotTimePicker({ windows = [], minutes = 20, value, onChange, includeTime }) {
  const groups = []
  for (const window of windows) {
    const from = timeToMinutes(window.timeFrom)
    const to = timeToMinutes(window.timeTo)
    if (from == null || to == null) continue
    const times = []
    for (let start = from; start + minutes <= to; start += 5) {
      times.push(minutesToTime(start))
    }
    if (times.length) groups.push({ window, times })
  }

  if (includeTime && !groups.some((g) => g.times.includes(clock(includeTime)))) {
    groups.push({
      window: { timeFrom: includeTime, timeTo: includeTime },
      times: [clock(includeTime)],
    })
  }

  if (!groups.length) return null

  return (
    <div className="visit-times">
      {groups.map(({ window, times }) => (
        <Fragment key={`${window.timeFrom}-${window.timeTo}`}>
          <div className="visit-times__window">
            من {formatTime(window.timeFrom)} لـ {formatTime(window.timeTo)}
          </div>
          <div className="visit-times__chips" role="group" aria-label="وقت البداية">
            {times.map((time) => (
              <button
                key={time}
                type="button"
                className={`visit-time-chip${clock(value) === time ? ' is-active' : ''}`}
                aria-pressed={clock(value) === time}
                onClick={() => onChange(time)}
              >
                <span dir="ltr">{formatTime(time)}</span>
              </button>
            ))}
          </div>
        </Fragment>
      ))}
    </div>
  )
}
