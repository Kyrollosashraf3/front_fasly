import { useMemo, useState } from 'react'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { ContactActions } from '../../components/ui/ContactActions'
import { Input } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { Toolbar } from '../../components/ui/Toolbar'
import { formatDate, formatTime, todayISO } from '../../lib/format'
import RecordVisitDialog from './RecordVisitDialog'
import { useVisitRequests, useVisits } from './useVisits'

/**
 * «حجز ولم يأتي» — مقارنة الحجوزات المقبولة بسجل الاعترافات:
 * الطلب اللي تاريخه عدّى ومفيش اعتراف متسجل لنفس الشخص في نفس اليوم.
 */
export default function VisitNoShows() {
  // المقبولة بس: المعلّقة لسه محتاجة قرار، والملغية مش حجز.
  const requests = useVisitRequests({ status: 'approved' })
  const visits = useVisits({})
  const [day, setDay] = useState('')
  const [recording, setRecording] = useState(null)

  const rows = useMemo(() => {
    const today = todayISO()
    const seen = new Set(
      (visits.data || []).map((row) => `${row.personId}|${row.visitDate}`),
    )
    return (requests.data || [])
      .filter((row) => {
        if (row.status !== 'approved') return false
        if (!row.visitDate || row.visitDate > today) return false
        if (day && row.visitDate !== day) return false
        return !seen.has(`${row.personId}|${row.visitDate}`)
      })
      .sort((a, b) => String(b.visitDate).localeCompare(String(a.visitDate)))
  }, [requests.data, visits.data, day])

  const loading = requests.loading && !requests.data
  const error = requests.error || visits.error
  const retry = () => {
    requests.refetch()
    visits.refetch()
  }

  return (
    <div className="visit-stack">
      <Toolbar>
        <Input
          type="date"
          value={day}
          onChange={(event) => setDay(event.target.value)}
          aria-label="فلتر يوم الحجز"
          className="visit-filter"
        />
        {day && (
          <Button variant="secondary" size="sm" onClick={() => setDay('')}>
            كل الأيام
          </Button>
        )}
      </Toolbar>

      <p className="muted small">
        الطلبات اللي اتقبلت وعدّ يومها ومفيش اعتراف متسجل لنفس الشخص في نفس اليوم.
      </p>

      {loading ? (
        <SkeletonRows rows={5} cols={4} />
      ) : error ? (
        <ErrorState error={error} onRetry={retry} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="check"
          title="مفيش حجوزات من غير اعتراف"
          message="كل اللي حجز اتسجل له اعتراف، أو مفيش حجوزات عدّى يومها."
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
              render: (row) => (
                <span className="visit-who">
                  <span>{row.personName}</span>
                  <ContactActions phone={row.personPhone} phone2={row.personPhone2} />
                </span>
              ),
            },
            {
              key: 'visitDate',
              label: 'يوم الحجز',
              mobile: 'يوم الحجز',
              render: (row) => formatDate(row.visitDate),
            },
            {
              key: 'visitTime',
              label: 'الميعاد',
              mobile: 'الميعاد',
              align: 'center',
              render: (row) => (
                <span dir="ltr" className="visit-clock">
                  {formatTime(row.visitTime)}
                </span>
              ),
            },
            {
              key: 'status',
              label: 'الحالة',
              mobile: 'الحالة',
              sortable: false,
              render: () => <Badge kind="gold">ماتسجلش اعتراف</Badge>,
            },
            {
              key: 'actions',
              label: '',
              sortable: false,
              render: (row) => (
                <IconButton
                  icon={<Icon name="clipboard" size={16} />}
                  label="سجّل الاعتراف"
                  onClick={() =>
                    setRecording({
                      personId: row.personId,
                      personName: row.personName,
                      requestId: row.id,
                      visitDate: row.visitDate,
                    })
                  }
                />
              ),
            },
          ]}
        />
      )}

      {recording && (
        <RecordVisitDialog
          preset={recording}
          onClose={() => setRecording(null)}
          onSaved={retry}
        />
      )}
    </div>
  )
}
