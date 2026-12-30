import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { useLastClassId } from '../../hooks'
import { Icon } from '../ui/Icon'
import { Avatar } from '../ui/Avatar'
import { ROLE_LABELS } from '../../lib/roles'
import { userLabel } from '../../lib/constants'
import RecordVisitDialog from '../../features/visits/RecordVisitDialog'
import { DownloadAppsDialog } from '../ui/DownloadApps'
import logo from '../../assets/logo-light.png'
import { accountLinks, classIdFrom } from './navLinks'
import { ClassesList, NavItem, SidebarGroups } from './SidebarNav'

export function Sidebar({ onClose }) {
  const { user, logout, classes, classReady, canAccess, currentRole, can } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const modal = useModal()
  // «تسجيل اعتراف» لأبونا: إجراء خارجي في الشريط، مش تبويب جوه صفحة المواعيد.
  const [recording, setRecording] = useState(false)
  const [downloads, setDownloads] = useState(false)
  const [search, setSearch] = useState('')
  const recordVisit = can.recordVisits()
  // «افتقاد» لأبونا بيفتح نفس صفحة الخادم (/followup) بدل نافذة منفصلة.
  const followUp = can.writeFollowUp(user)

  // Keep the class links visible on global routes by remembering the last
  // class the user opened (a single-class login uses his only class).
  const inClass = classIdFrom(pathname)
  const lastClass = useLastClassId(inClass)
  const remembered = lastClass && classReady && canAccess(lastClass) ? lastClass : null
  const classId = inClass || remembered || (classReady && classes.length === 1 ? String(classes[0].id) : null)
  // A super admin works across every class, so he gets global modules instead
  // of a class-scoped menu he would have to re-pick on every screen.
  const multi = classes.length > 1

  const handleLogout = async () => {
    const ok = await modal.confirm({
      title: 'تسجيل الخروج؟',
      message: 'هتخرج من حسابك على الجهاز ده.',
      confirmLabel: 'تسجيل الخروج',
      kind: 'danger',
    })
    if (!ok) return
    logout()
    onClose?.()
    navigate('/login', { replace: true })
  }

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <img className="sidebar__logo" src={logo} alt="نور" />
        <div className="sidebar__brand-text">
          <div className="sidebar__title">نور</div>
          <div className="sidebar__subtitle">إدارة مدارس الأحد</div>
        </div>
      </div>

      <div className="sidebar__body">
        <div className="sidebar__search">
          <Icon name="search" size={15} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث عن صفحة..."
            aria-label="بحث في القائمة"
          />
          {search && (
            <button
              type="button"
              className="sidebar__search-clear"
              aria-label="مسح البحث"
              onClick={() => setSearch('')}
            >
              <Icon name="close" size={13} />
            </button>
          )}
        </div>

        {recordVisit && (
          <div className="sidebar__section sidebar__quick">
            <button
              type="button"
              className="nav-link nav-link--accent"
              onClick={() => setRecording(true)}
            >
              <span className="nav-link__icon">
                <Icon name="clipboard" size={17} />
              </span>
              <span className="truncate">تسجيل اعتراف</span>
            </button>
            {followUp && (
              <NavItem
                to="/followup"
                icon="heart"
                label="افتقاد"
                onClick={onClose}
              />
            )}
          </div>
        )}
        <SidebarGroups
          search={search}
          classId={classId}
          onNavigate={() => {
            setSearch('')
            onClose?.()
          }}
        />
        {!multi && !classId && <ClassesList onNavigate={onClose} />}
      </div>

      <div className="sidebar__footer">
        <div className="sidebar__user">
          <Avatar name={userLabel(user)} size="sm" gold />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="sidebar__user-name">{userLabel(user)}</div>
            <div className="sidebar__user-role">
              {ROLE_LABELS[currentRole] || ROLE_LABELS[user?.role] || currentRole}
            </div>
          </div>
        </div>

        <button
          type="button"
          className="nav-link"
          onClick={() => setDownloads(true)}
          style={{ width: '100%' }}
        >
          <span className="nav-link__icon">
            <Icon name="download" size={17} />
          </span>
          تحميل التطبيق
        </button>

        {accountLinks.map((l) => (
          <NavItem key={l.to} {...l} onClick={onClose} />
        ))}

        <button type="button" className="nav-link" onClick={handleLogout} style={{ width: '100%' }}>
          <span className="nav-link__icon">
            <Icon name="logout" size={17} />
          </span>
          تسجيل الخروج
        </button>
      </div>

      {recording && <RecordVisitDialog onClose={() => setRecording(false)} />}
      {downloads && <DownloadAppsDialog open onClose={() => setDownloads(false)} />}
    </aside>
  )
}
