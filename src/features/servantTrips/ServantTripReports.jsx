import { useMemo, useState } from 'react'
import { Badge } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/components/ui/Badge'
import { IconButton } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/components/ui/Button'
import { SearchInput } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/components/ui/Field'
import { Icon } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/components/ui/Icon'
import { EmptyState } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/components/ui/States'
import { Table } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/components/ui/Table'
import { formatDate, num } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/lib/format'
import { normalizeSearch } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/lib/search'
import '../myTrip/myTrip.css'

const isComplete = (row) => (row.remaining ?? 0) <= 0

export function ServantTripAnalysis({ rows }) {
  const [nameFilter, setNameFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const filtered = useMemo(() => {
    const query = normalizeSearch(nameFilter)
    return rows.filter((row) => {
      if (!row.registered) return false
      if (statusFilter === 'complete' && !isComplete(row)) return false
      if (statusFilter === 'remaining' && isComplete(row)) return false
      return !query || normalizeSearch(row.teacher_name).includes(query)
    })
  }, [rows, nameFilter, statusFilter])

  const totals = useMemo(
    () => filtered.reduce(
      (acc, row) => ({
        paid: acc.paid + (row.total_paid ?? 0),
        remaining: acc.remaining + Math.max(0, row.remaining ?? 0),
      }),
      { paid: 0, remaining: 0 },
    ),
    [filtered],
  )

  return (
    <div className="mytrip__panel">
      <div className="mytrip__panel-head">
        <div>
          <h3 className="mytrip__panel-title">اشتراكات الرحلة</h3>
          <p className="mytrip__panel-sub">
            المدفوع: <strong>{num(totals.paid)} ج</strong>
            {totals.remaining > 0 && (
              <> • الباقي: <strong className="mytrip__sub--due">{num(totals.remaining)} ج</strong></>
            )}
          </p>
        </div>
      </div>

      <div className="mytrip__filters">
        <SearchInput value={nameFilter} onChange={setNameFilter} placeholder="فلتر باسم الخادم..." />
        <div className="mytrip__seg" role="group" aria-label="فلتر الحالة">
          {[
            { value: 'all', label: 'الكل' },
            { value: 'complete', label: 'مكتمل' },
            { value: 'remaining', label: 'الباقي' },
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              className={`mytrip__seg-btn${statusFilter === option.value ? ' mytrip__seg-btn--active' : ''}`}
              onClick={() => setStatusFilter(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="inbox" title="لا توجد نتائج" message="لا يوجد خدام مطابقون للفلتر المختار." />
      ) : (
        <div className="mytrip__analysis-list">
          {filtered.map((row) => {
            const complete = isComplete(row)
            const reserved = (row.total_paid ?? 0) <= 0
            return (
              <div key={row.teacher_id} className="mytrip__analysis-card">
                <div className="mytrip__analysis-card-name">
                  {row.teacher_name}
                  <Badge kind={complete ? 'green' : reserved ? 'neutral' : 'gold'}>
                    {complete ? 'مكتمل' : reserved ? 'حجز اسم' : 'جزئي'}
                  </Badge>
                </div>
                <div className="mytrip__analysis-card-amounts">
                  <span className="mytrip__pill mytrip__pill--paid">
                    <span className="mytrip__pill-label">دفع</span>
                    <strong className="mytrip__pill-val">{num(row.total_paid ?? 0)} ج</strong>
                  </span>
                  <span className="mytrip__pill mytrip__pill--due">
                    <span className="mytrip__pill-label">باقي</span>
                    <strong className="mytrip__pill-val">{num(Math.max(0, row.remaining ?? 0))} ج</strong>
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function ServantTripStatus({ rows, tripCost }) {
  const stats = useMemo(() => {
    const registered = rows.filter((row) => row.registered).length
    const collected = rows.reduce((sum, row) => sum + (row.total_paid ?? 0), 0)
    const expected = registered * tripCost
    const remaining = Math.max(0, expected - collected)
    const percent = expected > 0 ? Math.round((collected / expected) * 100) : 0
    return { registered, collected, expected, remaining, percent }
  }, [rows, tripCost])

  const barWidth = Math.min(100, Math.max(0, stats.percent))

  return (
    <div className="mytrip__panel">
      <div className="mytrip__stats-grid">
        <div className="mytrip__stat-box">
          <div className="mytrip__stat-value">{stats.registered}/{rows.length}</div>
          <div className="mytrip__stat-label">خدام مشتركون</div>
        </div>
        <div className="mytrip__stat-box">
          <div className="mytrip__stat-value">{num(stats.expected)}</div>
          <div className="mytrip__stat-label">المتوقع (جنيه)</div>
        </div>
        <div className="mytrip__stat-box">
          <div className="mytrip__stat-value mytrip__stat-value--good">{num(stats.collected)}</div>
          <div className="mytrip__stat-label">المحصّل فعليًا (جنيه)</div>
        </div>
        <div className="mytrip__stat-box">
          <div className="mytrip__stat-value mytrip__stat-value--due">{num(stats.remaining)}</div>
          <div className="mytrip__stat-label">الباقي (جنيه)</div>
        </div>
      </div>

      <div className="mytrip__chart">
        <div className="mytrip__bar-row">
          <span className="mytrip__bar-label">المتوقع</span>
          <div className="mytrip__bar-track">
            <div className="mytrip__bar-fill mytrip__bar-fill--expected" style={{ width: '100%' }} />
          </div>
          <span className="mytrip__bar-value">{num(stats.expected)}</span>
        </div>
        <div className="mytrip__bar-row">
          <span className="mytrip__bar-label">المحصّل</span>
          <div className="mytrip__bar-track">
            <div className="mytrip__bar-fill" style={{ width: `${barWidth}%` }} />
          </div>
          <span className="mytrip__bar-value">{num(stats.collected)}</span>
        </div>
      </div>

      <p className="mytrip__caption">
        نسبة التحصيل <strong>{stats.percent}%</strong> من المبلغ المتوقع للمشتركين.
      </p>
    </div>
  )
}

export function ServantAccount({ rows, payments, tripCost }) {
  const registeredRows = useMemo(() => rows.filter((row) => row.registered), [rows])
  const [search, setSearch] = useState('')
  const [teacherId, setTeacherId] = useState(null)
  const results = useMemo(() => {
    const query = search.trim()
    if (!query) return []
    return registeredRows.filter((row) => row.teacher_name?.includes(query))
  }, [registeredRows, search])

  const teacher = registeredRows.find((row) => String(row.teacher_id) === String(teacherId))
  const history = teacher
    ? payments.filter((payment) => String(payment.teacher_id) === String(teacher.teacher_id))
    : []

  const clear = () => {
    setSearch('')
    setTeacherId(null)
  }

  return (
    <div className="mytrip__panel">
      {registeredRows.length === 0 ? (
        <EmptyState icon="servant" title="لا يوجد خدام مشتركون" message="لا يوجد خدام مسجلون في هذه الرحلة." />
      ) : (
        <>
          <div className="mytrip__search-wrap">
            <Icon name="search" size={16} />
            <input
              className="mytrip__search-input"
              type="text"
              placeholder="اكتب اسم الخادم..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setTeacherId(null)
              }}
              autoComplete="off"
            />
            {search && (
              <button className="mytrip__search-clear" onClick={clear} aria-label="مسح">
                <Icon name="x" size={14} />
              </button>
            )}
          </div>

          {!teacherId && results.length > 0 && (
            <div className="mytrip__boys-list">
              {results.map((row) => (
                <button
                  key={row.teacher_id}
                  className="mytrip__boy-row"
                  onClick={() => setTeacherId(row.teacher_id)}
                >
                  <span className="mytrip__boy-row-name">{row.teacher_name}</span>
                  <span className="mytrip__boy-row-summary">
                    <span className="mytrip__summary-label">دفع</span>
                    <strong className="mytrip__summary-amount">{num(row.total_paid ?? 0)} ج</strong>
                    <span className="mytrip__summary-sep" />
                    <span className="mytrip__summary-label">باقي</span>
                    <strong className={`mytrip__summary-amount${(row.remaining ?? 0) > 0 ? ' mytrip__summary-amount--due' : ''}`}>
                      {num(Math.max(0, row.remaining ?? 0))} ج
                    </strong>
                  </span>
                </button>
              ))}
            </div>
          )}

          {!teacherId && !search && (
            <EmptyState icon="search" title="ابحث عن خادم" message="اكتب اسم الخادم في خانة البحث." inline />
          )}
          {!teacherId && search && results.length === 0 && (
            <EmptyState icon="search" title="لا نتائج" message="لا يوجد خادم مشترك بهذا الاسم." inline />
          )}

          {teacher && (
            <div className="mytrip__account-card">
              <div className="mytrip__account-card-name">
                {teacher.teacher_name}
                <Badge kind={isComplete(teacher) ? 'green' : (teacher.total_paid ?? 0) <= 0 ? 'neutral' : 'gold'}>
                  {isComplete(teacher) ? 'مكتمل' : (teacher.total_paid ?? 0) <= 0 ? 'حجز اسم' : 'جزئي'}
                </Badge>
              </div>
              <div className="mytrip__account-card-amounts">
                <span className="mytrip__pill mytrip__pill--paid">
                  <span className="mytrip__pill-label">دفع</span>
                  <strong className="mytrip__pill-val">{num(teacher.total_paid ?? 0)} ج</strong>
                </span>
                <span className="mytrip__pill mytrip__pill--due">
                  <span className="mytrip__pill-label">باقي</span>
                  <strong className="mytrip__pill-val">{num(Math.max(0, teacher.remaining ?? 0))} ج</strong>
                </span>
                <span className="mytrip__pill mytrip__pill--neutral">
                  <span className="mytrip__pill-label">الإجمالي</span>
                  <strong className="mytrip__pill-val">{num(tripCost)} ج</strong>
                </span>
              </div>

              {history.length === 0 ? (
                <EmptyState icon="inbox" title="لا توجد دفعات" message="لم يسجل هذا الخادم أي دفعة بعد." inline />
              ) : (
                <div className="mytrip__history-list">
                  {history.map((payment) => (
                    <div key={payment.id} className="mytrip__history-item">
                      <div className="mytrip__history-top">
                        <div className="mytrip__history-left">
                          <div className="mytrip__history-date">{formatDate(payment.date || payment.created_at)}</div>
                          <Badge kind={payment.type === 'recover' ? 'red' : 'green'}>
                            {payment.type === 'recover' ? 'استرداد' : 'دفعة'}
                          </Badge>
                        </div>
                        <div className="mytrip__history-right">
                          <span className={`mytrip__amount${payment.type === 'recover' ? ' mytrip__amount--due' : ''}`}>
                            {num(payment.value)} ج
                          </span>
                        </div>
                      </div>
                      {(payment.created_by_name || payment.note) && (
                        <div className="mytrip__history-note">
                          <Icon name={payment.note ? 'note' : 'servant'} size={12} />
                          <span>{payment.note || payment.created_by_name}</span>
                        </div>
                      )}
                      {payment.note && payment.created_by_name && (
                        <div className="mytrip__history-note">
                          <Icon name="servant" size={12} />
                          <span>{payment.created_by_name}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function ServantAccountStatement({ payments, onEdit, onRemove }) {
  const rows = useMemo(() => {
    const totals = new Map()
    const names = new Map()
    payments.forEach((payment) => {
      const id = payment.created_by != null && payment.created_by !== ''
        ? String(payment.created_by)
        : '__unknown__'
      const value = Number(payment.value) || 0
      totals.set(id, (totals.get(id) ?? 0) + (payment.type === 'recover' ? -value : value))
      if (payment.created_by_name) names.set(id, payment.created_by_name)
    })

    return [...totals.entries()]
      .map(([id, total]) => ({
        id,
        name: id === '__unknown__' ? 'غير معروف' : names.get(id) || `مستخدم #${id}`,
        total,
      }))
      .filter((row) => row.total !== 0)
      .sort((a, b) => b.total - a.total)
  }, [payments])
  const grandTotal = rows.reduce((sum, row) => sum + row.total, 0)
  const paymentColumns = [
    { key: 'teacher_name', label: 'الخادم', mobile: 'الخادم' },
    { key: 'type', label: 'الحركة', mobile: 'الحركة', render: (row) => row.type === 'recover' ? 'استرداد' : 'دفع' },
    { key: 'value', label: 'المبلغ', mobile: 'المبلغ', render: (row) => `${num(row.value)} ج` },
    { key: 'date', label: 'التاريخ', mobile: 'التاريخ', render: (row) => formatDate(row.date || row.created_at, { withDay: false }) },
    { key: 'created_by_name', label: 'سجله', mobile: 'سجله' },
    {
      key: 'actions',
      label: 'إجراءات',
      sortable: false,
      render: (row) => (
        <span className="servant-trips__actions">
          <IconButton icon={<Icon name="edit" size={15} />} label="تعديل" onClick={() => onEdit(row)} />
          <IconButton danger icon={<Icon name="trash" size={15} />} label="حذف" onClick={() => onRemove(row)} />
        </span>
      ),
    },
  ]

  return (
    <div className="mytrip__panel">
      <div className="mytrip__panel-head">
        <div>
          <h3 className="mytrip__panel-title">كشف حساب الخدام</h3>
          <p className="mytrip__panel-sub">
            إجمالي المحصّل عبر الخدام: <strong>{num(grandTotal)} ج</strong>
          </p>
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon="inbox" title="لا توجد دفعات" message="لم يُسجَّل أي مبلغ في هذه الرحلة بعد." />
      ) : (
        <div className="mytrip__analysis-list">
          {rows.map((row) => (
            <div key={row.id} className="mytrip__analysis-card">
              <div className="mytrip__analysis-card-name">{row.name}</div>
              <strong className={row.total < 0 ? 'mytrip__amount mytrip__amount--due' : 'mytrip__amount'}>
                {num(row.total)} ج
              </strong>
            </div>
          ))}
        </div>
      )}
      <h3 className="servant-trips__statement-title">حركات الدفع والاسترداد</h3>
      {payments.length === 0 ? (
        <EmptyState icon="inbox" title="لا توجد حركات" message="سجّل أول دفعة أو استرداد." />
      ) : (
        <Table
          columns={paymentColumns}
          rows={payments}
          rowKey={(row) => row.id}
          compact
          stackOnMobile
        />
      )}
    </div>
  )
}
