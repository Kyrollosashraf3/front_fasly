import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import { formatDate } from '../../lib/format'
import RecordVisitDialog from './RecordVisitDialog'
import { usePersonOptions, useVisitLogActions, useVisits } from './useVisits'

/** «سجل الاعتراف» — the father's own records, note included. */
export default function VisitLog() {
  const toast = useToast()
  const personOptions = usePersonOptions()
  const { pending, remove } = useVisitLogActions()

  const [personId, setPersonId] = useState('')
  const [date, setDate] = useState('')
  const [dialog, setDialog] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const visits = useVisits({ personId, dateFrom: date, dateTo: date })
  const rows = visits.data || []

  const doDelete = async () => {
    try {
      await remove(deleting.id)
      toast.success('الاعتراف اتحذف')
      setDeleting(null)
      visits.refetch()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div className="visit-stack">
      <Toolbar>
        <SearchSelect
          value={personId}
          onChange={setPersonId}
          options={personOptions}
          placeholder="كل الأشخاص"
          className="visit-filter"
        />
        <Input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          aria-label="فلتر التاريخ"
          className="visit-filter"
        />
        {(personId || date) && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setPersonId('')
              setDate('')
            }}
          >
            مسح الفلاتر
          </Button>
        )}
        <ToolbarSpacer />
        <Button variant="primary" icon="＋" onClick={() => setDialog({ preset: null })}>
          تسجيل اعتراف
        </Button>
      </Toolbar>

      {visits.loading && !visits.data ? (
        <SkeletonRows rows={4} cols={3} />
      ) : visits.error ? (
        <ErrorState error={visits.error} onRetry={visits.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="clipboard"
          title="مفيش اعترافات مسجلة"
          message="سجّل أول اعتراف من زرار «تسجيل اعتراف»."
          inline
        />
      ) : (
        <div className="visit-cards">
          {rows.map((row) => (
            <article className="visit-card" key={row.id}>
              <div className="visit-card__head">
                <div>
                  <div className="visit-card__title">{row.personName}</div>
                  <div className="visit-card__sub">
                    {formatDate(row.visitDate)} · عند {row.fatherName}
                  </div>
                </div>
                {row.nextVisitDate && (
                  <span className="visit-next">
                    الجاي: {formatDate(row.nextVisitDate, { withDay: false })}
                  </span>
                )}
              </div>

              {row.note ? (
                <details className="visit-note">
                  <summary>الملاحظة</summary>
                  <p>{row.note}</p>
                </details>
              ) : null}

              <div className="visit-card__actions">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setDialog({ editing: row })}
                >
                  تعديل
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setDeleting(row)}>
                  حذف
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {dialog && (
        <RecordVisitDialog
          preset={dialog.preset}
          editing={dialog.editing}
          onClose={() => setDialog(null)}
          onSaved={visits.refetch}
        />
      )}

      {deleting && (
        <Modal
          size="sm"
          title="حذف الاعتراف"
          onClose={() => setDeleting(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setDeleting(null)}>
                رجوع
              </Button>
              <Button
                variant="solid-danger"
                loading={pending === 'remove'}
                onClick={doDelete}
              >
                حذف
              </Button>
            </>
          }
        >
          <p className="muted">
            هتحذف اعتراف {deleting.personName} يوم{' '}
            {formatDate(deleting.visitDate, { withDay: false })}. مش هينفع نرجّعه.
          </p>
        </Modal>
      )}
    </div>
  )
}
