import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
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

  // `?tab=requests` بيوصل من الإشعار (طلب جديد) على تبويب الطلبات مباشرة.
  const [params, setParams] = useSearchParams()
  const requestedTab = params.get('tab')
  const [tab, setTabState] = useState(staff ? 'store' : 'available')
  const [issueRequest, setIssueRequest] = useState(null)

  const allowedTabs = new Set(
    [
      'available',
      'mine',
      'holdings',
      staff && 'store',
      staff && 'requests',
      staff && 'issue',
      staff && 'outstanding',
      staff && 'movements',
    ].filter(Boolean),
  )
  const activeTab = requestedTab && allowedTabs.has(requestedTab) ? requestedTab : tab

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
    setTabState('issue')
  }

  const setTab = (next) => {
    setTabState(next)
    if (requestedTab) {
      const nextParams = new URLSearchParams(params)
      nextParams.delete('tab')
      setParams(nextParams, { replace: true })
    }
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

      <Tabs value={activeTab} onChange={pickTab} options={options} />

      <div className="inv-body">
        {activeTab === 'available' && <AvailableItems />}
        {activeTab === 'mine' && <MyRequests />}
        {activeTab === 'holdings' && <MyHoldings />}
        {activeTab === 'store' && <InventoryStore onOpenTab={pickTab} />}
        {activeTab === 'requests' && <InventoryRequests onIssue={openIssue} />}
        {activeTab === 'issue' && (
          <InventoryIssue
            key={issueRequest?.id || 'new'}
            initialRequest={issueRequest}
            onDone={() => pickTab('issue')}
          />
        )}
        {activeTab === 'outstanding' && <InventoryOutstanding />}
        {activeTab === 'movements' && <InventoryMovements />}
      </div>
    </>
  )
}
