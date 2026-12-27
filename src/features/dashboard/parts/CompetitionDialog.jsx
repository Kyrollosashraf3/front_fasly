import { useEffect, useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Field, Input } from '../../../components/ui/Field'
import { Modal } from '../../../components/ui/Modal'

/**
 * CompetitionDialog — confirms a competition created from a dashboard list.
 *
 * The list already chose the class, the boys and the name; the dialog only lets
 * the amin adjust the name / reward before the school records them all at once.
 */
export function CompetitionDialog({
  open,
  initialName = '',
  count = 0,
  note,
  onClose,
  onConfirm,
}) {
  const [name, setName] = useState(initialName)
  const [value, setValue] = useState('50')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(initialName)
    setValue('50')
    setError('')
    setBusy(false)
  }, [open, initialName])

  const submit = async (e) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('اكتب اسم المسابقة.')
      return
    }
    const amount = Number(value)
    if (!Number.isInteger(amount) || amount < 0) {
      setError('أدخل عدد طايو صحيحًا.')
      return
    }
    setError('')
    setBusy(true)
    try {
      await onConfirm?.(name.trim(), amount)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      size="sm"
      title="إنشاء مسابقة"
      sub="المسابقة هتتضاف في المسابقات والأولاد هيتسجلوا تلقائيًا"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button variant="primary" type="submit" form="competition-form" loading={busy}>
            إنشاء المسابقة
          </Button>
        </>
      }
    >
      <form id="competition-form" className="stack" onSubmit={submit} noValidate>
        <Field label="اسم المسابقة" required htmlFor="competition-name" error={error && !name.trim() ? error : ''}>
          <Input
            id="competition-name"
            value={name}
            error={error && !name.trim() ? error : ''}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field
          label="قيمة الطايو"
          required
          htmlFor="competition-value"
          error={error && name.trim() ? error : ''}
          hint={`هيتم تسجيل ${count} ولد تلقائيًا في المسابقة.`}
        >
          <Input
            id="competition-value"
            type="number"
            min="0"
            step="1"
            dir="ltr"
            value={value}
            error={error && name.trim() ? error : ''}
            onChange={(e) => setValue(e.target.value)}
          />
        </Field>
        {note && <p className="small muted" style={{ margin: 0 }}>{note}</p>}
      </form>
    </Modal>
  )
}
