import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../context/TitleContext'
import { PageHead } from '../../components/ui/PageHead'
import { Tabs } from '../../components/ui/Toolbar'
import BookVisit from './BookVisit'
import MyVisits from './MyVisits'
import VisitLog from './VisitLog'
import VisitLookup from './VisitLookup'
import VisitNoShows from './VisitNoShows'
import VisitOverview from './VisitOverview'
import VisitRequests from './VisitRequests'
import VisitSchedule from './VisitSchedule'
import './visits.css'

/**
 * VisitsPage — one route, tabs filtered by capability.
 *
 * The first tab follows the role: a boy / servant books, the secretary and
 * the father answer requests, the platform owner lands on the overview.
 */
export default function VisitsPage() {
  usePageTitle('الاعتراف')
  const { can, currentRole } = useAuth()

  const options = [
    { value: 'book', label: 'احجز اعتراف' },
    { value: 'mine', label: 'حجوزاتي' },
    can.respondVisitReq() && { value: 'requests', label: 'الطلبات' },
    can.recordVisits() && { value: 'noShow', label: 'حجز ولم يأتي' },
    can.recordVisits() && { value: 'log', label: 'سجل الاعتراف' },
    can.recordVisits() && { value: 'lookup', label: 'كشف' },
    can.manageVisitSlots() && { value: 'schedule', label: 'الجدولة' },
    can.seeVisitOverview() && { value: 'overview', label: 'المواظبة' },
  ].filter(Boolean)

  const defaultTab = () => {
    if (currentRole === 'super_admin') return 'overview'
    if (currentRole === 'abona' || currentRole === 'assistant') return 'requests'
    return 'book'
  }

  const [tab, setTab] = useState(defaultTab)

  return (
    <>
      <PageHead
        title="الاعتراف"
        sub="احجز ميعادك، وتابع طلبات الاعتراف والمواظبة."
      />

      <Tabs value={tab} onChange={setTab} options={options} />

      <div className="visit-body">
        {tab === 'book' && <BookVisit onBooked={() => setTab('mine')} />}
        {tab === 'mine' && <MyVisits onBook={() => setTab('book')} />}
        {tab === 'requests' && <VisitRequests />}
        {tab === 'noShow' && <VisitNoShows />}
        {tab === 'log' && <VisitLog />}
        {tab === 'lookup' && <VisitLookup />}
        {tab === 'schedule' && <VisitSchedule />}
        {tab === 'overview' && <VisitOverview />}
      </div>
    </>
  )
}
