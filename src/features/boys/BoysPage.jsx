import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { usePageTitle } from '../../context/TitleContext'
import { Icon } from '../../components/ui/Icon'
import { Button } from '../../components/ui/Button'
import { Table } from '../../components/ui/Table'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { ImportResult } from '../../components/ui/ImportResult'
import { BoyAPI, LocationAPI } from '../../lib/endpoints'
import { BoyForm } from './BoyForm'
import { BoyProfileModal } from './BoyProfile'
import { BoysToolbar } from './BoysToolbar'
import { DuplicateNamesModal } from './DuplicateNamesModal'
import { boysColumns } from './boysColumns'
import { useBoysList } from './useBoysList'
import './boys.css'

export default function BoysPage() {
  const list = useBoysList()
  const {
    classLabel,
    classId,
    multi,
    picked,
    setPicked,
    stage,
    pickStage,
    visibleClasses,
    toast,
    allClasses,
    label,
    canManageBoys,
    canWrite,
    search,
    setSearch,
    flag,
    setFlag,
    formOpen,
    setFormOpen,
    editing,
    viewing,
    setViewing,
    importResult,
    setImportResult,
    dupsOpen,
    setDupsOpen,
    dupsVersion,
    reload,
    boys,
    loading,
    error,
    refetch,
    rows,
    flaggedCount,
    openCreate,
    openEdit,
    remove,
  } = list

  usePageTitle(`الأولاد — ${label}`)

  // A duplicate-name note on another screen sends you here with the boy to
  // open: ?boy=ID is read once, the card opens and the address is cleaned up.
  const [params, setParams] = useSearchParams()
  const openId = params.get('boy')

  useEffect(() => {
    if (!openId) return
    const rest = new URLSearchParams(params)
    rest.delete('boy')
    setParams(rest, { replace: true })
    BoyAPI.get(openId)
      .then(setViewing)
      .catch((err) => toast.error(err.message))
  }, [openId, params, setParams, setViewing, toast])

  /** Record GPS location for a boy: asks browser permission, then POSTs to backend. */
  const handleRecordLocation = async (boyId) => {
    if (!navigator.geolocation) {
      toast.error('المتصفح لا يدعم خدمة تحديد الموقع.')
      return
    }

    const ok = window.confirm('هل تريد تسجيل موقع هذا الولد الحالي؟')
    if (!ok) return

    try {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true })
      })

      const { latitude, longitude } = position.coords

      await LocationAPI.recordBoyLocation(boyId, { latitude, longitude })

      // Refresh the list so the pin icon updates to "set" state
      refetch()
      toast.success('تم تسجيل الموقع بنجاح.')
    } catch (err) {
      let msg = 'فشل تسجيل الموقع.'
      if (err instanceof GeolocationPositionError) {
        switch (err.code) {
          case err.PERMISSION_DENIED:
            msg = 'تم رفض السماح بالوصول للموقع.'
            break
          case err.POSITION_UNAVAILABLE:
            msg = 'معلومات الموقع غير متوفرة.'
            break
          case err.TIMEOUT:
            msg = 'انتهت مهلة طلب الموقع.'
            break
          default:
            msg = 'خطأ غير معروف في خدمة الموقع.'
        }
      } else if (err.response?.data?.detail) {
        msg = err.response.data.detail
      } else if (err.message) {
        msg = err.message
      }
      toast.error(msg)
    }
  }

  const columns = boysColumns({
    classId,
    multi,
    classLabel,
    canManageBoys,
    canWrite,
    setViewing,
    openEdit,
    remove,
    refetch: reload,
    onRecordLocation: handleRecordLocation,
  })

  return (
    <>
      <div className="page-head">
        <div>
          <nav className="page-head__crumb">
            <a href="#/">الرئيسية</a>
            <span aria-hidden="true">/</span>
            {allClasses ? (
              <span>الأولاد</span>
            ) : (
              <>
                <a href={`#/class/${classId}`}>{label}</a>
                <span aria-hidden="true">/</span>
                <span>الأولاد</span>
              </>
            )}
          </nav>
          <div className="page-head__sub">
            {boys?.length ?? 0} ولد {allClasses ? '' : `في ${label}`}{' '}
            {flaggedCount > 0 && `· ${flaggedCount} محتاجين متابعة`}
          </div>
        </div>

        {canManageBoys && (
          <Button variant="primary" icon={<Icon name="plus" size={16} />} onClick={openCreate}>
            إضافة ولد
          </Button>
        )}
      </div>

      <BoysToolbar
        classId={classId}
        multi={multi}
        picked={picked}
        setPicked={setPicked}
        stage={stage}
        pickStage={pickStage}
        visibleClasses={visibleClasses}
        search={search}
        setSearch={setSearch}
        flag={flag}
        setFlag={setFlag}
        boys={boys}
        flaggedCount={flaggedCount}
        canManageBoys={canManageBoys}
        canWrite={canWrite}
        setImportResult={setImportResult}
        refetch={refetch}
        toast={toast}
        onOpenDuplicates={() => setDupsOpen(true)}
      />

      <div style={{ marginTop: 'var(--sp-4)' }}>
        {loading ? (
          <SkeletonRows rows={7} cols={6} />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={search || flag !== 'all' ? 'search' : 'boys'}
            title={search || flag !== 'all' ? 'لا توجد نتائج' : 'لا يوجد أولاد'}
            message={
              search || flag !== 'all'
                ? 'جرّب بحثًا مختلفًا.'
                : canManageBoys
                  ? 'ابدأ بإضافة أولاد الفصل.'
                  : 'لسه مفيش أولاد متسجلين في الفصل ده.'
            }
            action={
              canManageBoys && !search && flag === 'all' ? (
                <Button variant="primary" icon={<Icon name="plus" size={16} />} onClick={openCreate}>
                  إضافة ولد
                </Button>
              ) : null
            }
          />
        ) : (
          <Table columns={columns} rows={rows} rowKey={(b) => b.id} stackOnMobile />
        )}
      </div>

      <DuplicateNamesModal
        open={dupsOpen}
        onClose={() => setDupsOpen(false)}
        classId={classId}
        label={label}
        version={dupsVersion}
        canManageBoys={canManageBoys}
        canWrite={canWrite}
        toast={toast}
        openEdit={openEdit}
        setViewing={setViewing}
        remove={remove}
      />

      <BoyForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        boy={editing}
        defaultClassId={classId ? Number(classId) : undefined}
        onSaved={reload}
      />

      <BoyProfileModal
        open={Boolean(viewing)}
        boy={viewing}
        onClose={() => setViewing(null)}
        onChanged={reload}
      />

      <ImportResult
        open={Boolean(importResult)}
        result={importResult}
        onClose={() => setImportResult(null)}
        noun="الأولاد"
      />
    </>
  )
}
