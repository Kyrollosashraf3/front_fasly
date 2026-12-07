import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { ServantTripAPI } from '../../lib/endpoints'
import { todayISO } from '../../lib/format'

/**
 * ServantTripDialog — create or edit a church-wide servant trip.
 *
 * Same shape as a boy trip except it targets no class: every servant of the
 * church answers for it.
 */
export function ServantTripDialog({ trip, onClose, onSaved, onDelete }) {
  const toast = useToast()
  const isEdit = Boolean(trip)
  const [name, setName] = useState(trip?.name || '')
  const [cost, setCost] = useState(trip ? String(trip.cost) : '')
  const [date, setDate] = useState(trip?.created_at || todayISO())
  const [status, setStatus] = useState(trip?.status || 'active')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    if (!name.trim() || cost === '' || !Number.isFinite(Number(cost)) || Number(cost) < 0) return
    setBusy(true)
    const payload = {
      name: name.trim(),
      cost: Number(cost),
      created_at: date || undefined,
      ...(isEdit ? { status } : {}),
    }
    try {
      if (isEdit) await ServantTripAPI.update(trip.id, payload)
      else await ServantTripAPI.create(payload)
      toast.success(isEdit ? 'تم تعديل الرحلة.' : 'تمت إضافة الرحلة.')
      onSaved?.()
      onClose()
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={isEdit ? 'تعديل رحلة الخدام' : 'إضافة رحلة للخدام'}
      sub="لخدام كل فصول الكنيسة"
      onClose={onClose}
      footer={
        <>
          {isEdit && onDelete && (
            <Button variant="danger" onClick={() => onDelete(trip)}>
              حذف الرحلة
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button variant="primary" type="submit" form="servant-trip-form" loading={busy}>
            {isEdit ? 'حفظ' : 'إضافة'}
          </Button>
        </>
      }
    >
      <form id="servant-trip-form" className="stack" onSubmit={submit}>
        <Field label="اسم الرحلة" required htmlFor="servant-trip-name">
          <Input
            id="servant-trip-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="قيمة الاشتراك لكل خادم (جنيه)" required htmlFor="servant-trip-cost">
          <Input
            id="servant-trip-cost"
            type="number"
            min="0"
            step="1"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
          />
        </Field>
        <Field label="التاريخ" htmlFor="servant-trip-date">
          <Input
            id="servant-trip-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        {isEdit && (
          <Field label="الحالة" htmlFor="servant-trip-status">
            <Select
              id="servant-trip-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="active">نشطة</option>
              <option value="inactive">قديمة</option>
            </Select>
          </Field>
        )}
      </form>
    </Modal>
  )
}
