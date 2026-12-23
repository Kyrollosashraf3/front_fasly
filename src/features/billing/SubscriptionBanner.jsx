import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { Icon } from '../../components/ui/Icon'
import { ROLES, effectiveRole } from '../../lib/roles'

const VISIBLE = new Set(['expired', 'expiring', 'suspended', 'none'])
const EXPIRY_ONLY = new Set(['expired', 'expiring', 'suspended'])

/**
 * SubscriptionBanner — the note the sign-in check leaves on screen.
 *
 * It appears only when the church's package needs attention (expired, about to
 * expire, suspended, or never chosen) and can be dismissed for the session.
 */
export default function SubscriptionBanner() {
  const { subscription, user, currentRole } = useAuth()
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    setDismissed(false)
  }, [subscription?.status, subscription?.expiry_date])

  const role = currentRole || effectiveRole(user)
  const canManage = [ROLES.ADMIN, ROLES.GENERAL_ADMIN, ROLES.ABONA, ROLES.SUPER_ADMIN].includes(
    role,
  )
  // «بدون باقة» is the management's problem, not the servants': only an amin
  // sees that note, and only the paying states are shown to everyone else.
  const shown = canManage ? VISIBLE : EXPIRY_ONLY
  if (!subscription?.note || dismissed || !shown.has(subscription.status)) return null

  return (
    <div className={`sub-banner sub-banner--${subscription.status}`} role="status">
      <Icon name="alert" size={17} />
      <div className="sub-banner__text">
        <b>{subscription.church_name}</b>
        <span>{subscription.note}</span>
      </div>
      {canManage && (
        <Link to="/subscription" className="sub-banner__link">
          تفاصيل الاشتراك
        </Link>
      )}
      <button
        type="button"
        className="sub-banner__close"
        aria-label="إغلاق التنبيه"
        onClick={() => setDismissed(true)}
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  )
}
