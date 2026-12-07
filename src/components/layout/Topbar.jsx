import { useAuth } from '../../context/AuthContext'
import { useChurch } from '../../context/ChurchContext'
import { useTopbarTitle } from '../../context/TitleContext'
import { userLabel } from '../../lib/constants'
import { isSuperAdmin } from '../../lib/roles'
import { AssignmentPicker } from '../ui/AssignmentPicker'
import { Avatar } from '../ui/Avatar'
import { Icon } from '../ui/Icon'
import { NotificationsBell } from './NotificationsBell'

/** Topbar — page title on the leading side, identity chip on the trailing.
 *  It is the only place a page name is shown, so the name lives here.
 *  Now also carries the global church filter dropdown. */
export function Topbar({ onMenu }) {
  const { user } = useAuth()
  const { churches, selectedChurchId, handleChurchChange, loading, error } = useChurch()
  const title = useTopbarTitle()
  const name = userLabel(user)
  const owner = isSuperAdmin(user)

  return (
    <header className="topbar">
      <div className="topbar__left">
        <button type="button" className="menu-toggle" onClick={onMenu} aria-label="فتح القائمة">
          <Icon name="menu" size={18} />
        </button>
        <h1 className="topbar__title">{title || 'فصلي'}</h1>
      </div>

      <div className="topbar__center">
        {/* A login is pinned to its own church by the server, so the church
            picker is the platform owner's alone. */}
        {owner &&
          (loading ? (
            <span className="topbar__church-loading">جاري تحميل الكنائس…</span>
          ) : error ? (
            <span className="topbar__church-error">خطأ في تحميل الكنائس</span>
          ) : churches.length > 1 ? (
            <div className="topbar__church-filter">
              <Icon name="filter" size={14} className="topbar__church-icon" />
              <select
                className="topbar__church-select"
                value={selectedChurchId ?? ''}
                onChange={handleChurchChange}
                aria-label="اختر الكنيسة"
              >
                <option value="">كل الكنائس</option>
                {churches.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          ) : churches.length === 1 ? (
            <span className="topbar__church-single">{churches[0].name}</span>
          ) : null)}
        <AssignmentPicker />
      </div>

      <div className="topbar__right">
        <NotificationsBell />
        <span className="user-chip">
          <Avatar name={name} size="sm" />
          <span className="user-chip__name">{name}</span>
        </span>
      </div>
    </header>
  )
}
