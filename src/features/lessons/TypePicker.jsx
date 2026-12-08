import { useEffect, useMemo, useState } from 'react'
import { Field, Input, Select } from '../../components/ui/Field'
import { useLessonTypes } from './useLessons'

/** The API's defaults, used when `/lesson-types` is unreachable. */
export const TYPE_FALLBACK = ['كتاب مقدس', 'عقيدة', 'طقس', 'ألعاب', 'عمل فني', 'فيديو']

const OTHER = '__other__'

/**
 * TypePicker — the lesson's الصنف.
 *
 * A plain select of the base list plus every type already used in the church,
 * with «أخرى...» revealing a free-text input. The final value is always a
 * string, so the caller never deals with which mode produced it.
 */
export default function TypePicker({ value, onChange, label = 'الصنف', required = true }) {
  const types = useLessonTypes()
  const options = useMemo(() => {
    const defaults = types.data?.defaults?.length ? types.data.defaults : TYPE_FALLBACK
    return [...new Set([...defaults, ...(types.data?.used || [])])]
  }, [types.data])

  const known = Boolean(value) && options.includes(value)
  const [custom, setCustom] = useState(false)

  useEffect(() => {
    if (value && options.length && !options.includes(value)) setCustom(true)
  }, [value, options])

  const selectValue = custom ? OTHER : known ? value : value ? OTHER : ''

  return (
    <>
      <Field label={label} required={required} hint="اختار نوع، أو اكتب نوع جديد">
        <Select
          value={selectValue}
          onChange={(event) => {
            const next = event.target.value
            if (next === OTHER) {
              setCustom(true)
              onChange('')
              return
            }
            setCustom(false)
            onChange(next)
          }}
        >
          <option value="">اختار النوع</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
          <option value={OTHER}>أخرى...</option>
        </Select>
      </Field>
      {selectValue === OTHER && (
        <Field label="اكتب النوع" required={required}>
          <Input
            value={value || ''}
            onChange={(event) => onChange(event.target.value)}
            placeholder="مثال: مسرح"
            maxLength={255}
          />
        </Field>
      )}
    </>
  )
}
