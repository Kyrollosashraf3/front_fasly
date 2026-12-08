import { useEffect, useMemo, useState } from 'react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Field, Select } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../context/ToastContext'
import { ClassAPI, PersonImportAPI } from '../../lib/endpoints'
import { ASSIGNABLE_ROLES } from './constants'

const STATUS = {
  create: { label: 'جديد', kind: 'green' },
  assign: { label: 'موجود — تعيين جديد', kind: 'blue' },
  skip: { label: 'متعيّن بالفعل', kind: 'neutral' },
  ambiguous: { label: 'محتاج تأكيد', kind: 'gold' },
}

/**
 * PersonImportDialog — upload the people sheet, look before importing.
 *
 * The preview never writes. It splits the rows exactly the way the sheet must
 * be read: new humans, humans we already know (they only gain an assignment -
 * this is how a boy becomes a servant), rows already assigned, and problems.
 * A row whose name matches several people asks «هل ده نفس الشخص؟» and imports
 * nothing for that row until an answer is picked.
 */
export function PersonImportDialog({ onClose, onSaved }) {
  const toast = useToast()
  const [file, setFile] = useState(null)
  const [defaultRole, setDefaultRole] = useState('')
  const [defaultClassId, setDefaultClassId] = useState('')
  const [classes, setClasses] = useState([])
  const [preview, setPreview] = useState(null)
  const [decisions, setDecisions] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    ClassAPI.list()
      .then((rows) => alive && setClasses(Array.isArray(rows) ? rows : []))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const runPreview = async (picked) => {
    if (!picked) return
    setBusy(true)
    setError(null)
    setPreview(null)
    setDecisions({})
    try {
      const result = await PersonImportAPI.preview(picked, {
        defaultRole,
        defaultClassId,
      })
      setPreview(result)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const pick = (event) => {
    const picked = event.target.files?.[0] || null
    setFile(picked)
    runPreview(picked)
  }

  const apply = async () => {
    if (!file) return
    setBusy(true)
    try {
      const result = await PersonImportAPI.apply(file, {
        defaultRole,
        defaultClassId,
        decisions,
      })
      setPreview(result)
      setDecisions({})
      toast.success(
        `تم استيراد ${result.summary.create + result.summary.assign} صف.`,
      )
      onSaved?.()
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy(false)
    }
  }

  const groups = useMemo(() => {
    const rows = preview?.rows || []
    return {
      create: rows.filter((r) => r.action === 'create'),
      assign: rows.filter((r) => r.action === 'assign'),
      skip: rows.filter((r) => r.action === 'skip'),
      ambiguous: rows.filter((r) => r.action === 'ambiguous'),
    }
  }, [preview])

  const pending = groups.ambiguous.filter((row) => !decisions[String(row.row)])
  const applied = preview && !preview.dry_run

  return (
    <Modal
      open
      size="lg"
      title="استيراد الشعب من Excel"
      sub="الاسم، التليفون، الكنيسة، الدور، الفصل — صف لكل تعيين (كرر الشخص لو ليه أكتر من فصل)، وشوف كل صف قبل الحفظ"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {applied ? 'إغلاق' : 'إلغاء'}
          </Button>
          {!applied && (
            <Button
              variant="primary"
              loading={busy}
              disabled={!preview || preview.dry_run === false || pending.length > 0}
              onClick={apply}
            >
              تأكيد الاستيراد
            </Button>
          )}
        </>
      }
    >
      <div className="stack">
        <div className="people__upload">
          <label className="people__file">
            <input
              type="file"
              accept=".xlsx,.xlsm"
              onChange={pick}
              className="people__file-input"
            />
            <Icon name="upload" size={18} />
            <span>{file ? file.name : 'اختار ملف Excel'}</span>
          </label>
          <Button
            variant="ghost"
            size="sm"
            icon={<Icon name="download" size={15} />}
            onClick={() => PersonImportAPI.template()}
          >
            تحميل النموذج
          </Button>
        </div>

        {!file && (
          <p className="people__hint">
            لو الملف مفيهوش عمود «الدور» أو «الفصل»، اختار القيمة الافتراضية
            اللي تتطبق على كل الصفوف.
          </p>
        )}

        <div className="people__defaults">
          <Field label="دور افتراضي (لو مفيش عمود)" htmlFor="import-role">
            <Select
              id="import-role"
              value={defaultRole}
              onChange={(e) => setDefaultRole(e.target.value)}
            >
              <option value="">من الملف</option>
              {ASSIGNABLE_ROLES.filter((option) => !option.noClass).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="فصل افتراضي (لو مفيش عمود)" htmlFor="import-class">
            <Select
              id="import-class"
              value={defaultClassId}
              onChange={(e) => setDefaultClassId(e.target.value)}
              searchable
              searchPlaceholder="ابحث باسم الفصل..."
            >
              <option value="">من الملف</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {error && <p className="people__error">{error.message}</p>}

        {preview && (
          <>
            <div className="people__counts">
              <span>
                <strong>{preview.summary.rows}</strong> صف
              </span>
              <span>
                جديد <strong>{preview.summary.create}</strong>
              </span>
              <span>
                موجود <strong>{preview.summary.assign}</strong>
              </span>
              <span>
                متعيّن <strong>{preview.summary.skip}</strong>
              </span>
              <span>
                مشاكل <strong>{preview.summary.errors + preview.summary.ambiguous}</strong>
              </span>
            </div>

            {applied && (
              <p className="people__done">
                <Icon name="check" size={15} /> اتطبّق الملف. جديد:{' '}
                {preview.summary.create} — تعيينات جديدة: {preview.summary.assign}.
              </p>
            )}

            {(groups.create.length > 0 || groups.assign.length > 0) && (
              <div className="people__preview">
                {[...groups.create, ...groups.assign].map((row) => (
                  <div className="people__row" key={`${row.action}-${row.row}`}>
                    <span className="people__row-num">{row.row}</span>
                    <span className="people__row-name">{row.name}</span>
                    <span className="people__row-phone" dir="ltr">
                      {row.phone || '—'}
                    </span>
                    <span className="people__row-role">
                      {row.role_label} · {row.class_name || '—'}
                      {row.church_name ? ` · ${row.church_name}` : ''}
                    </span>
                    <Badge kind={STATUS[row.action].kind}>
                      {STATUS[row.action].label}
                    </Badge>
                  </div>
                ))}
              </div>
            )}

            {groups.ambiguous.length > 0 && !applied && (
              <div className="people__ambiguous">
                <h4>فيه أكتر من شخص بنفس الاسم — اختار نفس الشخص</h4>
                {groups.ambiguous.map((row) => (
                  <div className="people__question" key={row.row}>
                    <div className="people__question-head">
                      <span className="people__row-name">
                        صف {row.row}: {row.name}
                      </span>
                      <span className="people__row-role">
                        {row.role_label} · {row.class_name || '—'}
                      </span>
                    </div>
                    <Select
                      value={decisions[String(row.row)] || ''}
                      onChange={(e) =>
                        setDecisions((current) => ({
                          ...current,
                          [String(row.row)]: e.target.value,
                        }))
                      }
                    >
                      <option value="">— اختار —</option>
                      {row.candidates.map((candidate) => (
                        <option key={candidate.person_id} value={candidate.person_id}>
                          {candidate.full_name} · {candidate.phone || 'بدون رقم'} ·{' '}
                          {candidate.roles.join(' / ') || 'بدون دور'}
                        </option>
                      ))}
                      <option value="new">ده شخص جديد فعلاً</option>
                    </Select>
                  </div>
                ))}
              </div>
            )}

            {preview.errors.length > 0 && (
              <div className="people__problems">
                <h4>صفوف فيها مشكلة (مش هتتستورد)</h4>
                {preview.errors.map((row) => (
                  <div className="people__problem" key={row.row}>
                    <span className="people__row-num">{row.row}</span>
                    <span>{row.name || 'بدون اسم'}</span>
                    <span className="people__problem-text">{row.error}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
