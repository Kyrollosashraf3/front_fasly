import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../context/TitleContext'
import { PageHead } from '../../components/ui/PageHead'
import { Tabs } from '../../components/ui/Toolbar'
import AvailableItems from './AvailableItems'
import InventoryIssue from './InventoryIssue'
import InventoryMovements from './InventoryMovements'
import InventoryOutstanding from './InventoryOutstanding'
import InventoryRequests from './InventoryRequests'
import InventoryStore from './InventoryStore'
import MyHoldings from './MyHoldings'
import MyRequests from './MyRequests'
import './inventory.css'

/**
 * InventoryPage — one route, tabs filtered by capability.
 * Staff land on the store; everyone else lands on the available items.
 */
export default function InventoryPage() {
  usePageTitle('وسائل الإيضاح')
  const { can } = useAuth()
  const staff = can.manageInventory()

  const [tab, setTab] = useState(staff ? 'store' : 'available')
  const [issueRequest, setIssueRequest] = useState(null)

  const options = [
    { value: 'available', label: 'الوسائل المتاحة' },
    { value: 'mine', label: 'طلباتي' },
    { value: 'holdings', label: 'عهدتي' },
    staff && { value: 'store', label: 'المخزن' },
    staff && { value: 'requests', label: 'الطلبات' },
    staff && { value: 'issue', label: 'تسليم' },
    staff && { value: 'outstanding', label: 'ما لم يرجع' },
    staff && { value: 'movements', label: 'الحركات' },
  ].filter(Boolean)

  const openIssue = (request) => {
    setIssueRequest(request)
    setTab('issue')
  }

  const pickTab = (next) => {
    if (next !== 'issue') setIssueRequest(null)
    setTab(next)
  }

  return (
    <>
      <PageHead
        title="وسائل الإيضاح"
        sub="اطلب اللي محتاجه، وتابع العهدة والمخزن."
      />

      <Tabs value={tab} onChange={pickTab} options={options} />

      <div className="inv-body">
        {tab === 'available' && <AvailableItems />}
        {tab === 'mine' && <MyRequests />}
        {tab === 'holdings' && <MyHoldings />}
        {tab === 'store' && <InventoryStore onOpenTab={pickTab} />}
        {tab === 'requests' && <InventoryRequests onIssue={openIssue} />}
        {tab === 'issue' && (
          <InventoryIssue
            key={issueRequest?.id || 'new'}
            initialRequest={issueRequest}
            onDone={() => pickTab('issue')}
          />
        )}
        {tab === 'outstanding' && <InventoryOutstanding />}
        {tab === 'movements' && <InventoryMovements />}
      </div>
    </>
  )
}
