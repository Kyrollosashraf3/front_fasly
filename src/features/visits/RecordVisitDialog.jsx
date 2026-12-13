import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { invalidateDirectory } from '../../lib/endpoints'
import { formatDate, todayISO } from '../../lib/format'
import NewPersonFields from './NewPersonFields'
import { EMPTY_NEW_PERSON } from './personForm'
import { usePersonOptions, useVisitLogActions } from './useVisits'

/**
 * One confession record. Opened from the log, from the overview, or from an
 * approved request (which locks the person and links the request). The note is
 * only ever read/written here, and only a father can open this screen at all.
 */
export default function RecordVisitDialog({ onClose, onSaved, preset, editing }) {
  const toast = useToast()
  const { classes = [] } = useAuth()
  const personOptions = usePersonOptions()
  const { pending, save } = useVisitLogActions()

  const lockedPerson = Boolean(preset?.personId || editing?.personId)
  const [personId, setPersonId] = useState(
    String(preset?.personId ?? editing?.personId ?? ''),
  )
  const [personName] = useState(preset?.personName || editing?.personName || '')
  const [visitDate, setVisitDate] = useState(
    preset?.visitDate || editing?.visitDate || todayISO(),
  )
  const [note, setNote] = useState(editing?.note ?? '')
  const [nextVisitDate, setNextVisitDate] = useState(editing?.nextVisitDate || '')
  // أبونا يسجل وقت ومدة الاعتراف الجاي بنفسه — الطلب بيتقبل تلقائيًا.
  const [nextVisitTime, setNextVisitTime] = useState(
    String(editing?.nextVisitTime || '').slice(0, 5),
  )
  const [nextVisitMinutes, setNextVisitMinutes] = useState(editing?.nextVisitMinutes || 20)
  // شخص مش في الشعب: يتكتب هنا ويتحفظ مع الاعتراف.
  const [mode, setMode] = useState('existing')
  const [newPerson, setNewPerson] = useState(EMPTY_NEW_PERSON)

  const submit = async (event) => {
    event.preventDefault()
    if (mode === 'existing' && !personId) return toast.error('اختار الشخص.')
    if (mode === 'new' && !newPerson.fullName.trim()) {
      return toast.error('اكتب اسم الشخص الجديد.')
    }
    if (!visitDate) return toast.error('تاريخ الاعتراف مطلوب.')
    if (nextVisitDate && nextVisitDate < visitDate) {
      return toast.error('ميعاد الاعتراف الجاي لا يسبق تاريخ الاعتراف.')
    }

    const next = {
      nextVisitDate,
      nextVisitTime: nextVisitDate ? nextVisitTime || undefined : undefined,
      nextVisitMinutes: nextVisitDate && nextVisitTime ? nextVisitMinutes : undefined,
    }
    const body = editing
      ? { visitDate, note, ...next }
      : {
          ...(mode === 'new'
            ? { newPerson: { ...newPerson, fullName: newPerson.fullName.trim() } }
            : { personId: Number(personId) }),
          visitDate,
          note,
          ...next,
          requestId: preset?.requestId || undefined,
        }

    try {
      await save(body, editing?.id)
      if (mode === 'new') invalidateDirectory()
      toast.success(editing ? 'الاعتراف اتعدل' : 'الاعتراف اتسجل')
      onSaved?.()
      onClose?.()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Modal
      title={editing ? 'تعديل الاعتراف' : 'تسجيل اعتراف'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button
            type="submit"
            form="record-visit-form"
            variant="primary"
            loading={pending === 'save'}
          >
            حفظ
          </Button>
        </>
      }
    >
      <form id="record-visit-form" className="visit-form" onSubmit={submit}>
        <Field
          label="الشخص"
          required
          hint={
            lockedPerson
              ? undefined
              : 'مش لازم يكون واخد ميعاد؛ تقدر تسجل لأي حد في الشعب أو تضيفه من هنا.'
          }
        >
          {lockedPerson ? (
            <div className="visit-locked">
              {personName || personOptions.find((o) => o.value === personId)?.label || '—'}
            </div>
          ) : (
            <>
              <div className="visit-persontabs" role="tablist" aria-label="شخص موجود أم جديد؟">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'existing'}
                  className={`visit-persontab${mode === 'existing' ? ' is-active' : ''}`}
                  onClick={() => setMode('existing')}
                >
                  شخص موجود
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'new'}
                  className={`visit-persontab${mode === 'new' ? ' is-active' : ''}`}
                  onClick={() => setMode('new')}
                >
                  + شخص جديد
                </button>
              </div>
              {mode === 'existing' ? (
                <SearchSelect
                  value={personId}
                  onChange={setPersonId}
                  options={personOptions}
                  placeholder="ابحث بالاسم"
                />
              ) : (
                <NewPersonFields
                  value={newPerson}
                  onChange={setNewPerson}
                  classes={classes}
                />
              )}
            </>
          )}
        </Field>

        <div className="visit-form__row">
          <Field label="تاريخ الاعتراف" required>
            <Input
              type="date"
              value={visitDate}
              max={todayISO()}
              onChange={(event) => setVisitDate(event.target.value)}
            />
          </Field>
          <Field label="ميعاد الاعتراف الجاي" hint="اختياري">
            <Input
              type="date"
              value={nextVisitDate}
              min={visitDate}
              onChange={(event) => setNextVisitDate(event.target.value)}
            />
          </Field>
        </div>

        {nextVisitDate && (
          <div className="visit-form__row">
            <Field label="وقت الاعتراف الجاي" hint="اختياري — الطلب بيتقبل تلقائيًا">
              <Input
                type="time"
                value={nextVisitTime}
                onChange={(event) => setNextVisitTime(event.target.value)}
              />
            </Field>
            <Field label="المدة" hint="دقائق">
              <Select
                value={nextVisitMinutes}
                onChange={(event) => setNextVisitMinutes(Number(event.target.value))}
              >
                {[10, 15, 20, 25, 30, 45].map((value) => (
                  <option key={value} value={value}>
                    {value} دقيقة
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}

        <Field label="الملاحظة" hint="الملاحظة ظاهرة لأبونا بس">
          <Textarea
            rows={4}
            maxLength={4000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="ملاحظات الاعتراف..."
          />
        </Field>

        {preset?.requestId && (
          <div className="muted small">
            هذا الاعتراف مرتبط بطلب حجز يوم{' '}
            {formatDate(preset.visitDate, { withDay: false })}.
          </div>
        )}
      </form>
    </Modal>
  )
}
