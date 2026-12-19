import { useRef, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { Button, IconButton } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { Textarea } from '../../components/ui/Field'
import { ErrorState, Loading } from '../../components/ui/States'
import { ImageAPI, LessonFileAPI, ReferenceAPI } from '../../lib/endpoints'
import { formatDate } from '../../lib/format'
import './images.css'

/**
 * ImagesSection — gallery + multi-file upload with a note.
 *
 *   kind="person"  -> photos of a person (/persons/{person_id}/images)
 *   kind="lesson"  -> PDF files of a lesson distribution
 *                     (/lesson-assigns/{assign_id}/images)
 *   kind="folder"  -> files inside a «مراجع» folder
 *                     (/reference-folders/{folder_id}/images)
 */
export function ImagesSection({
  kind,
  targetId,
  canUpload = true,
  canDelete = false,
  accept = 'image/*',
  addLabel,
  notePlaceholder = 'اكتب ملاحظة (اختياري)...',
  emptyText = 'لسه مفيش ملفات.',
  onChanged,
}) {
  const { user } = useAuth()
  const toast = useToast()
  const inputRef = useRef(null)
  const [picked, setPicked] = useState([])
  const [note, setNote] = useState('')
  const [uploading, setUploading] = useState(false)

  const { data, loading, error, refetch } = useQuery(
    () => {
      if (kind === 'person') return ImageAPI.forPerson(targetId)
      if (kind === 'folder') return ReferenceAPI.files(targetId)
      return LessonFileAPI.list(targetId)
    },
    [kind, String(targetId ?? '')],
    { enabled: Boolean(targetId) },
  )

  const files = data || []
  const imageKind = accept.includes('image')
  const addText = addLabel || (imageKind ? 'رفع صور' : 'رفع ملفات')

  const pick = (event) => {
    const list = Array.from(event.target.files || [])
    if (list.length) setPicked(list)
    event.target.value = ''
  }

  const upload = async () => {
    if (!picked.length) return
    setUploading(true)
    try {
      if (kind === 'person') {
        await ImageAPI.uploadForPerson(targetId, picked, note)
      } else if (kind === 'folder') {
        await ReferenceAPI.upload(targetId, picked, note)
      } else {
        await LessonFileAPI.upload(targetId, picked, note)
      }
      toast.success(imageKind ? 'تم رفع الصور.' : 'تم رفع الملفات.')
      setPicked([])
      setNote('')
      refetch()
      onChanged?.()
    } catch (err) {
      toast.error(err)
    } finally {
      setUploading(false)
    }
  }

  const remove = async (file) => {
    if (!window.confirm(`حذف «${file.fileName}»؟`)) return
    try {
      await ImageAPI.remove(file.id)
      toast.success('اتحذف الملف.')
      refetch()
      onChanged?.()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div className="images-section">
      {error ? (
        <ErrorState error={error} onRetry={refetch} inline />
      ) : loading && !data ? (
        <Loading label="جارٍ تحميل الملفات..." />
      ) : files.length === 0 ? (
        <p className="small muted images-empty">{emptyText}</p>
      ) : (
        <div className="images-grid">
          {files.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              canEditNote={canUpload}
              canDelete={
                canDelete ||
                (file.uploaderId != null &&
                  String(file.uploaderId) === String(user?.id))
              }
              onDelete={() => remove(file)}
              onChanged={() => {
                refetch()
                onChanged?.()
              }}
            />
          ))}
        </div>
      )}

      {canUpload && (
        <div className="images-upload">
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            multiple
            className="images-upload__input"
            onChange={pick}
          />
          <Button
            variant="secondary"
            icon={<Icon name="upload" size={16} />}
            onClick={() => inputRef.current?.click()}
          >
            {addText}
          </Button>

          {picked.length > 0 && (
            <div className="images-upload__box">
              <ul className="images-upload__list">
                {picked.map((file, index) => (
                  <li key={`${file.name}-${index}`}>
                    <Icon name="note" size={14} />
                    <span dir="ltr">{file.name}</span>
                  </li>
                ))}
              </ul>
              <Textarea
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={notePlaceholder}
                aria-label="ملاحظة"
              />
              <div className="images-upload__actions">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={uploading}
                  onClick={() => {
                    setPicked([])
                    setNote('')
                  }}
                >
                  إلغاء
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  loading={uploading}
                  onClick={upload}
                >
                  ارفع {picked.length > 1 ? `${picked.length} ملفات` : ''}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function FileCard({ file, canEditNote, canDelete, onDelete, onChanged }) {
  const toast = useToast()
  const [note, setNote] = useState(file.note || '')
  const [saving, setSaving] = useState(false)

  const saveNote = async () => {
    if ((file.note || '') === (note || '').trim()) return
    setSaving(true)
    try {
      await ImageAPI.updateNote(file.id, note)
      onChanged?.()
    } catch (err) {
      toast.error(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <figure className="images-card">
      {file.isImage ? (
        <a
          className="images-card__thumb"
          href={file.url}
          target="_blank"
          rel="noreferrer"
        >
          <img src={file.url} alt={file.note || file.fileName} loading="lazy" />
        </a>
      ) : (
        <a
          className="images-card__thumb images-card__thumb--file"
          href={file.url}
          target="_blank"
          rel="noreferrer"
        >
          <Icon name="note" size={28} />
          <span>
            {(file.fileName.split('.').pop() || 'ملف').toUpperCase()}
          </span>
        </a>
      )}
      <figcaption className="images-card__body">
        <div className="images-card__head">
          <span className="images-card__name" dir="ltr" title={file.fileName}>
            {file.fileName}
          </span>
          <span className="images-card__actions">
            <IconButton
              icon={<Icon name="download" size={15} />}
              label="تنزيل"
              onClick={() => ImageAPI.download(file)}
            />
            {canDelete && (
              <IconButton
                icon={<Icon name="trash" size={15} />}
                label="حذف"
                danger
                onClick={onDelete}
              />
            )}
          </span>
        </div>
        {canEditNote ? (
          <Textarea
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            onBlur={saveNote}
            placeholder="ملاحظة..."
            aria-label="ملاحظة"
          />
        ) : (
          file.note && <p className="images-card__note">{file.note}</p>
        )}
        <div className="images-card__meta">
          {file.uploaderName && <span>{file.uploaderName}</span>}
          {file.createdAt && <span>{formatDate(file.createdAt)}</span>}
          {saving && <span>جارٍ الحفظ...</span>}
        </div>
      </figcaption>
    </figure>
  )
}
