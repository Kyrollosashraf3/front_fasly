import { useRef, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { Button, IconButton } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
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

  emptyText = 'لسه مفيش ملفات.',
  onChanged,
}) {
  const { user } = useAuth()
  const toast = useToast()
  const inputRef = useRef(null)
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

  // الرفع فورًا عند اختيار الملف — بدون زر «رفع» وبدون صندوق ملاحظة كبير.
  const pick = async (event) => {
    const list = Array.from(event.target.files || [])
    event.target.value = ''
    if (!list.length) return
    setUploading(true)
    try {
      if (kind === 'person') {
        await ImageAPI.uploadForPerson(targetId, list, '')
      } else if (kind === 'folder') {
        await ReferenceAPI.upload(targetId, list, '')
      } else {
        await LessonFileAPI.upload(targetId, list, '')
      }
      toast.success(imageKind ? 'تم رفع الصور.' : 'تم رفع الملفات.')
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
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? 'جارٍ الرفع...' : addText}
          </Button>
        </div>
      )}
    </div>
  )
}

function FileCard({ file, canEditNote, canDelete, onDelete, onChanged }) {
  const toast = useToast()
  const [note, setNote] = useState(file.note || '')
  const [saving, setSaving] = useState(false)
  // صندوق الملاحظة يفتح بزرار «+» صغير بدل textarea كبير دائم.
  const [noteOpen, setNoteOpen] = useState(Boolean(file.note))
  // تفاصيل الملف (اسم، رافع، تاريخ، فولدر، ملاحظة) في نافذة small.
  const [detailsOpen, setDetailsOpen] = useState(false)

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
      <div className="images-card__thumb-wrap">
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
        <div className="images-card__overlay" role="group" aria-label="إجراءات">
          <IconButton
            icon={<Icon name="eye" size={15} />}
            label="تفاصيل"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDetailsOpen(true) }}
          />
          {canEditNote && (
            <IconButton
              icon={<Icon name="edit" size={15} />}
              label="تعديل ملاحظة"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setNoteOpen(true) }}
            />
          )}
          <IconButton
            icon={<Icon name="download" size={15} />}
            label="تنزيل"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); ImageAPI.download(file) }}
          />
          {canDelete && (
            <IconButton
              icon={<Icon name="trash" size={15} />}
              label="حذف"
              danger
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete?.() }}
            />
          )}
        </div>
      </div>
      <figcaption className="images-card__body">
        <div className="images-card__head">
          <span className="images-card__name" dir="ltr" title={file.fileName}>
            {file.fileName}
          </span>
        </div>
        {canEditNote ? (
          noteOpen ? (
            <Textarea
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              onBlur={saveNote}
              placeholder="ملاحظة..."
              aria-label="ملاحظة"
            />
          ) : (
            <button
              type="button"
              className="images-card__note-btn"
              onClick={() => setNoteOpen(true)}
              aria-label="إضافة ملاحظة"
            >
              <Icon name="plus" size={12} /> ملاحظة
            </button>
          )
        ) : (
          file.note && <p className="images-card__note">{file.note}</p>
        )}
        <div className="images-card__meta">
          {file.uploaderName && <span>{file.uploaderName}</span>}
          {saving && <span>جارٍ الحفظ...</span>}
        </div>

        {detailsOpen && (
          <Modal
            open
            onClose={() => setDetailsOpen(false)}
            size="sm"
            title="تفاصيل الملف"
            footer={
              <Button variant="primary" onClick={() => setDetailsOpen(false)}>
                إغلاق
              </Button>
            }
          >
            <div className="details">
              <div className="detail-row">
                <span className="detail-row__label">اسم الملف</span>
                <span className="detail-row__value" dir="ltr">{file.fileName}</span>
              </div>
              {file.uploaderName && (
                <div className="detail-row">
                  <span className="detail-row__label">رفعه</span>
                  <span className="detail-row__value">{file.uploaderName}</span>
                </div>
              )}
              {file.createdAt && (
                <div className="detail-row">
                  <span className="detail-row__label">تاريخ الرفع</span>
                  <span className="detail-row__value">{formatDate(file.createdAt)}</span>
                </div>
              )}
              {file.folderName && (
                <div className="detail-row">
                  <span className="detail-row__label">الفولدر</span>
                  <span className="detail-row__value">{file.folderName}</span>
                </div>
              )}
              {file.note && (
                <div className="detail-row">
                  <span className="detail-row__label">ملاحظة</span>
                  <span className="detail-row__value">{file.note}</span>
                </div>
              )}
            </div>
          </Modal>
        )}
      </figcaption>
    </figure>
  )
}
