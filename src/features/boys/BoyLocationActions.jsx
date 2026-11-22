import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { IconButton } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { LocationAPI } from '../../lib/endpoints'
import { getCurrentPosition, hasCoordinates, mapsUrl } from '../../lib/geo'
import './boy-location-actions.css'

/** Show a saved point or replace it with the current GPS position. */
export function BoyLocationActions({ boy, onSaved }) {
  const [expanded, setExpanded] = useState(false)
  const [saving, setSaving] = useState(false)
  const toast = useToast()
  const hasPoint = hasCoordinates(boy)

  const updateLocation = async () => {
    setSaving(true)
    try {
      const { latitude, longitude } = await getCurrentPosition()
      await LocationAPI.recordBoyLocation(boy.id, { latitude, longitude })
      setExpanded(false)
      toast.success('تم تحديث موقع الولد.')
      onSaved?.()
    } catch (error) {
      toast.error(error.message || 'فشل تحديث الموقع.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <span className="boy-location-actions">
      <IconButton
        icon={<Icon name="pin" size={16} className={hasPoint ? 'loc-icon--set' : 'loc-icon--empty'} />}
        label={hasPoint ? 'خيارات الموقع' : 'تسجيل موقع الولد'}
        aria-expanded={expanded}
        onClick={() => setExpanded((open) => !open)}
      />
      {expanded && (
        <span className="boy-location-actions__menu">
          <IconButton
            icon={<Icon name="eye" size={15} />}
            label={hasPoint ? 'عرض الموقع على خرائط جوجل' : 'لا يوجد موقع لعرضه'}
            disabled={!hasPoint}
            onClick={() => {
              if (hasPoint) window.open(mapsUrl(boy.latitude, boy.longitude), '_blank', 'noopener,noreferrer')
            }}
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
