import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { IconButton } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { LocationAPI } from '../../lib/endpoints'
import { getCurrentPosition, hasCoordinates, mapsUrl } from '../../lib/geo'
import './boy-location-actions.css'

/**
 * The pin beside a boy's name.
 *
 * No point yet: the pin is empty and a single tap captures the phone's GPS on
 * the spot (the servant is standing at the door). Once saved it turns green and
 * a tap opens a small menu instead — view the saved point on Google Maps, or
 * deliberately refresh it.
 */
export function BoyLocationActions({ boy, onSaved }) {
  const [expanded, setExpanded] = useState(false)
  const [saving, setSaving] = useState(false)
  const toast = useToast()
  const hasPoint = hasCoordinates(boy)

  const updateLocation = async () => {
    setSaving(true)
    try {
      const { latitude, longitude } = await getCurrentPosition()
      const saved = await LocationAPI.recordBoyLocation(boy.assignmentId, { latitude, longitude })
      setExpanded(false)
      toast.success(hasPoint ? 'تم تحديث موقع الولد.' : 'تم تسجيل موقع البيت.')
      onSaved?.({ latitude: saved?.latitude ?? latitude, longitude: saved?.longitude ?? longitude })
    } catch (error) {
      toast.error(error.message || 'فشل تحديث الموقع.')
    } finally {
      setSaving(false)
    }
  }

  const onPinClick = () => {
    if (hasPoint) setExpanded((open) => !open)
    else updateLocation()
  }

  return (
    <span className="boy-location-actions">
      <IconButton
        icon={<Icon name="pin" size={16} className={hasPoint ? 'loc-icon--set' : 'loc-icon--empty'} />}
        label={
          saving
            ? 'جارٍ تحديد الموقع...'
            : hasPoint
              ? 'خيارات الموقع'
              : 'تسجيل موقع الولد'
        }
        aria-expanded={hasPoint ? expanded : undefined}
        disabled={saving}
        onClick={onPinClick}
      />
      {expanded && hasPoint && (
        <span className="boy-location-actions__menu">
          <IconButton
            icon={<Icon name="eye" size={15} />}
            label="عرض الموقع على خرائط جوجل"
            onClick={() =>
              window.open(mapsUrl(boy.latitude, boy.longitude), '_blank', 'noopener,noreferrer')
            }
          />
          <IconButton
            icon={<Icon name="refresh" size={15} />}
            label={saving ? 'جارٍ تحديث الموقع' : 'تحديث الموقع الحالي'}
            disabled={saving}
            onClick={updateLocation}
          />
        </span>
      )}
    </span>
  )
}
