import { Link } from 'react-router-dom'
import { ErrorState, SkeletonRows } from '../../components/ui/States'
import { Kpi, KpiRow } from '../dashboard/parts'
import { useInvSummary } from '../inventory/useInventory'
import '../dashboard/dashboard.css'

/**
 * InventoryHome — the storekeeper's home, not the boys' week.
 *
 * A light read of the same summary the store tab shows, so he sees what is
 * waiting for him (requests, handovers, loans that never came back) before he
 * opens the module.
 */
export function InventoryHome() {
  const { data, loading, error, refetch } = useInvSummary()
  const s = data || {}

  return (
    <section className="home-dash" aria-label="نظرة على المخزن">
      <div className="dash-head">
        <h2 className="dash-head__title">نظرة سريعة على المخزن</h2>
        <Link to="/inventory" className="btn btn-accent btn-sm">
          افتح المخزن
        </Link>
      </div>

      {loading && !data ? (
        <SkeletonRows rows={2} cols={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} title="تعذّر تحميل أرقام المخزن" />
      ) : (
        <KpiRow>
          <Kpi
            hero
            value={s.itemsCount ?? 0}
            label="أصناف في المخزن"
            sub={`${s.lowStockCount ?? 0} صنف رصيده قليل`}
            numClassName={s.lowStockCount ? 'kpi-num--warn' : ''}
          />
          <Kpi
            value={s.pendingRequests ?? 0}
            label="طلبات في الانتظار"
            sub="مستنية قرارك"
            numClassName={s.pendingRequests ? 'kpi-num--warn' : ''}
          />
          <Kpi
            value={s.approvedWaitingIssue ?? 0}
            label="مستنية تسليم"
            sub="اتقبلت ولسه ما اتسلمتش"
          />
          <Kpi
            value={s.outstandingLines ?? 0}
            label="عهدة لم ترجع"
            sub={`${s.overdueLines ?? 0} متأخرة`}
            numClassName={s.overdueLines ? 'kpi-num--warn' : ''}
          />
        </KpiRow>
      )}
    </section>
  )
}
