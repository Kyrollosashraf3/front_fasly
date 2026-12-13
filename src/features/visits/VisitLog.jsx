import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { Button, IconButton } from '../../components/ui/Button'
import { Input } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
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
        <SkeletonRows rows={5} cols={5} />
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
        <Table
          stackOnMobile
          rows={rows}
          rowKey={(row) => row.id}
          columns={[
            {
              key: 'personName',
              label: 'الشخص',
              mobile: 'الشخص',
              render: (row) => <span className="visit-who">{row.personName}</span>,
            },
            {
              key: 'visitDate',
              label: 'التاريخ',
              mobile: 'التاريخ',
              render: (row) => formatDate(row.visitDate),
            },
            {
              key: 'fatherName',
              label: 'عند',
              mobile: 'عند',
              render: (row) => row.fatherName || '—',
            },
            {
              key: 'nextVisitDate',
              label: 'الجاي',
              mobile: 'الجاي',
              render: (row) =>
                row.nextVisitDate ? (
                  <span className="visit-next">
                    {formatDate(row.nextVisitDate, { withDay: false })}
                  </span>
                ) : (
                  <span className="muted">—</span>
                ),
            },
            {
              key: 'note',
              label: 'الملاحظة',
              mobile: 'الملاحظة',
              sortable: false,
              render: (row) =>
                row.note ? (
                  <details className="visit-note">
                    <summary>عرض</summary>
                    <p>{row.note}</p>
                  </details>
                ) : (
                  <span className="muted">—</span>
                ),
            },
            {
              key: 'actions',
              label: '',
              sortable: false,
              render: (row) => (
                <div className="visit-actions">
                  <IconButton
                    icon={<Icon name="edit" size={16} />}
                    label="تعديل الاعتراف"
                    onClick={() => setDialog({ editing: row })}
                  />
                  <IconButton
                    icon={<Icon name="trash" size={16} />}
                    label="حذف الاعتراف"
                    danger
                    onClick={() => setDeleting(row)}
                  />
                </div>
              ),
            },
          ]}
        />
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
