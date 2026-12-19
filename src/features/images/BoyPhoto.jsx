import { useState } from 'react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import './images.css'

/**
 * BoyPhoto — tiny round thumbnail of a person's latest photo.
 * Clicking it opens the photo full size in a modal.
 */
export function BoyPhoto({ url, note, name, className = '' }) {
  const [open, setOpen] = useState(false)
  if (!url) return null

  return (
    <>
      <button
        type="button"
        className={`boy-photo ${className}`}
        title={name ? `صورة ${name}` : 'عرض الصورة'}
        onClick={(event) => {
          event.stopPropagation()
          setOpen(true)
        }}
      >
        <img src={url} alt={name || 'صورة'} loading="lazy" />
      </button>
      {open && (
        <Modal
          open
          onClose={() => setOpen(false)}
          size="lg"
          title={name || 'الصورة'}
          sub={note || undefined}
          footer={
            <Button variant="primary" onClick={() => setOpen(false)}>
              إغلاق
            </Button>
          }
        >
          <div className="boy-photo__viewer">
            <img src={url} alt={name || 'صورة'} />
            {note && <p className="boy-photo__note">{note}</p>}
            <a
              className="boy-photo__link"
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              فتح الصورة في تاب جديد
            </a>
          </div>
        </Modal>
      )}
    </>
  )
}
