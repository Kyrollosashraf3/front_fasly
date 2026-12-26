import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { useToast } from '../../context/ToastContext'
import { ImageAPI } from '../../lib/endpoints'
import './images.css'

/**
 * PersonPhotoPicker — the current photo of a person with two ways to add a
 * new one: pick a file, or take the picture with the phone camera.
 *
 * The photo is uploaded at once; the newest upload becomes «الصورة الأخيرة»
 * that the boys list shows beside the name.
 */
export function PersonPhotoPicker({ personId, url = '', name = '', onChanged }) {
  const toast = useToast()
  const fileRef = useRef(null)
  const cameraRef = useRef(null)
  const [current, setCurrent] = useState(url)
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)

  // Blob previews are local to this component: free them when replaced/closed.
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )

  const upload = async (files) => {
    const list = Array.from(files || [])
    if (!list.length || !personId) return
    // Show the first chosen picture at once, before the upload finishes.
    setPreview(URL.createObjectURL(list[0]))
    setBusy(true)
    try {
      // One request carries every selected photo; the newest is shown beside the name.
      const saved = await ImageAPI.uploadForPerson(personId, list)
      const last = saved[saved.length - 1]
      if (last?.url) setCurrent(last.url)
      toast.success(list.length > 1 ? `تم رفع ${list.length} صور.` : 'تم رفع الصورة.')
      onChanged?.()
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy(false)
      setPreview('')
    }
  }

  const pick = (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    upload(files)
  }

  return (
    <div className="person-photo">
      <div className={`person-photo__frame${busy ? ' is-busy' : ''}`}>
        {preview || current ? (
          <img src={preview || current} alt={name || 'صورة'} />
        ) : (
          <Icon name="camera" size={26} />
        )}
        {busy && <span className="person-photo__loading">بيتحمّل...</span>}
      </div>

      <div className="person-photo__body">
        <span className="person-photo__title">صورة الولد</span>
        <span className="small muted">
          الصورة الأخيرة بتظهر جنب الاسم في الشعب.
        </span>
        <div className="person-photo__actions">
          <Button
            variant="secondary"
            size="sm"
            type="button"
            disabled={busy}
            icon={<Icon name="upload" size={15} />}
            onClick={() => fileRef.current?.click()}
          >
            رفع صور
          </Button>
          <Button
            variant="secondary"
            size="sm"
            type="button"
            disabled={busy}
            icon={<Icon name="camera" size={15} />}
            onClick={() => cameraRef.current?.click()}
          >
            التقاط صورة
          </Button>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="images-upload__input"
        onChange={pick}
      />
      {/* capture opens the phone camera directly; on a computer it is ignored. */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="images-upload__input"
        onChange={pick}
      />
    </div>
  )
}
