import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../context/TitleContext'
import { Icon } from '../../components/ui/Icon'
import { Button, IconButton } from '../../components/ui/Button'
import { Select } from '../../components/ui/Field'
import { StageSelect } from '../../components/ui/StageSelect'
import { EmptyState, ErrorState, Loading } from '../../components/ui/States'
import { ServantTripAPI, TripAPI } from '../../lib/endpoints'
import { classesForStage, stageLabel } from '../../lib/stages'
import { TripDialog } from './TripDialog'
import { ServantTripDialog } from '../servantTrips/ServantTripDialog'
import '../servantTrips/servantTrips.css'
import './myTrip.css'

const BOYS = 'boys'
const SERVANTS = 'servants'

/**
 * MyTripPage — «رحلتي», the one trips feature.
 *
 * The same screen now carries both kinds of trip: the class trips a servant
 * registers his boys on, and the church-wide servant trips the amins collect
 * for. A switch at the top picks which list is shown; everything else — the
 * poster-like cards, the active/old footer, the create and edit dialogs — is
 * shared, so the two were never separate modules.
 */
export default function MyTripPage() {
  const { classes, canPickClass, isSuperAdmin, allClassesLabel, can, user } = useAuth()
  // The father reads the trips as an overview; only class staff manage them.
  const manager = can.manageTrips(user)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const servantTrips = can.manageServantTrips(user)
  const kind = servantTrips && params.get('kind') === SERVANTS ? SERVANTS : BOYS

  usePageTitle(kind === SERVANTS ? 'رحلات الخدام' : 'رحلتي')

  const [trips, setTrips] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // The grid shows the active trips by default; the footer button toggles it.
  const [status, setStatus] = useState('active')
  // A class filter only appears for an amin whose reach holds several classes;
  // '' means every class he answers for.
  const [classId, setClassId] = useState('')
  // A stage choice narrows the class menu and, with no class picked, applies
  // itself to the whole page: every class of the stage answers at once.
  const [stage, setStage] = useState('')
  const visibleClasses = useMemo(() => classesForStage(classes, stage), [classes, stage])
  const stageKey = stage && !classId ? visibleClasses.map((c) => c.id).join(',') : ''
  const pickStage = (next) => {
    setStage(next)
    setClassId('')
  }

  const [formOpen, setFormOpen] = useState(false)
  const [editingTrip, setEditingTrip] = useState(null)

  const viewingInactive = status === 'inactive'

  const refetch = useCallback(async () => {
    setLoading(true)
    try {
      if (kind === SERVANTS) {
        const rows = await ServantTripAPI.list({ status })
        setTrips(Array.isArray(rows) ? rows : [])
      } else {
        const query = { status }
        if (classId) query.class_id = classId
        const ids = stageKey ? stageKey.split(',').map(Number) : []
        if (ids.length) {
          const lists = await Promise.all(
            ids.map((id) => TripAPI.list({ ...query, class_id: id })),
          )
          setTrips(lists.flat())
        } else {
          const rows = await TripAPI.list(query)
          setTrips(Array.isArray(rows) ? rows : [])
        }
      }
      setError(null)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [kind, status, classId, stageKey])

  useEffect(() => {
    refetch()
  }, [refetch])

  const activeClass = useMemo(
    () => classes.find((c) => String(c.id) === classId),
    [classes, classId],
  )

  const switchKind = (next) => {
    const query = new URLSearchParams(params)
    if (next === SERVANTS) query.set('kind', SERVANTS)
    else query.delete('kind')
    setParams(query, { replace: true })
    setClassId('')
    setStage('')
    setStatus('active')
  }

  const openCreate = () => {
    setEditingTrip(null)
    setFormOpen(true)
  }

  const openEdit = (trip) => {
    setEditingTrip(trip)
    setFormOpen(true)
  }

  const handleSaved = () => {
    // A new trip is active, so leave the old-trips view to show it.
    if (!editingTrip && viewingInactive) {
      setStatus('active')
      return
    }
    refetch()
  }

  const countLabel = viewingInactive
    ? trips.length
      ? `${trips.length} رحلة قديمة`
      : 'لا توجد رحلات قديمة'
    : trips.length
      ? `${trips.length} رحلة نشطة`
      : kind === SERVANTS
        ? 'رحلات الخدام'
        : 'الرحلات النشطة لفصلك'

  const openTrip = (trip) =>
    navigate(
      kind === SERVANTS ? `/myTrip/${trip.id}?kind=${SERVANTS}` : `/myTrip/${trip.id}`,
    )

  return (
    <>
      <div className="page-head mytrip__head">
        <div>
          <div className="page-head__sub">
            {countLabel}
            {kind === BOYS && activeClass ? ` — ${activeClass.name}` : ''}
            {kind === SERVANTS ? ' — لكل خدام الكنيسة' : ''}
          </div>
        </div>
        {manager && (
          <Button variant="primary" icon={<Icon name="plus" size={16} />} onClick={openCreate}>
            {kind === SERVANTS ? 'إضافة رحلة للخدام' : 'إضافة رحلة'}
          </Button>
        )}
      </div>

      {servantTrips && (
        <div className="mytrip__kinds" role="tablist" aria-label="نوع الرحلات">
          <button
            type="button"
            role="tab"
            aria-selected={kind === BOYS}
            className={`mytrip__kind${kind === BOYS ? ' is-active' : ''}`}
            onClick={() => switchKind(BOYS)}
          >
            <Icon name="boys" size={16} />
            رحلات الأولاد
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={kind === SERVANTS}
            className={`mytrip__kind${kind === SERVANTS ? ' is-active' : ''}`}
            onClick={() => switchKind(SERVANTS)}
          >
            <Icon name="servant" size={16} />
            رحلات الخدام
          </button>
        </div>
      )}

      {kind === BOYS && canPickClass && (
        <div className="mytrip__filterbar">
          <label className="mytrip__filter">
            <span className="mytrip__filter-label">اختر الفصل</span>
            <Select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              aria-label="اختر الفصل"
              searchable
              searchPlaceholder="ابحث باسم الفصل..."
            >
              <option value="">{stage ? `كل ${stageLabel(stage)}` : allClassesLabel}</option>
              {visibleClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>
          {isSuperAdmin && (
            <div className="stage-filters">
              <StageSelect value={stage} onChange={pickStage} />
            </div>
          )}
        </div>
      )}

      {loading ? (
        <Loading label="جارٍ تحميل الرحلات..." />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : trips.length === 0 ? (
        <EmptyState
          icon={viewingInactive ? 'history' : 'calendar'}
          title={
            viewingInactive
              ? 'لا توجد رحلات قديمة'
              : kind === SERVANTS
                ? 'لا توجد رحلات خدام نشطة'
                : 'لا توجد رحلات نشطة'
          }
          message={
            viewingInactive
              ? 'لم تُوقَف أي رحلة قديمة بعد.'
              : kind === SERVANTS
                ? 'الرحلة متاحة لخدام كل فصول الكنيسة.'
                : 'لم تُسجَّل أي رحلة فعالة لفصلك بعد.'
          }
          action={
            viewingInactive ? (
              <Button
                variant="secondary"
                icon={<Icon name="chevronStart" size={15} />}
                onClick={() => setStatus('active')}
              >
                العودة للرحلات النشطة
              </Button>
            ) : (
              manager && (
                <Button
                  variant="primary"
                  icon={<Icon name="plus" size={16} />}
                  onClick={openCreate}
                >
                  أضف أول رحلة
                </Button>
              )
            )
          }
        />
      ) : (
        <div className={`mytrip__grid${viewingInactive ? ' mytrip__grid--inactive' : ''}`}>
          {trips.map((trip) => (
            <div className="mytrip__trip" key={trip.id}>
              <button
                type="button"
                className="mytrip__trip-card"
                onClick={() => openTrip(trip)}
                aria-label={`فتح رحلة ${trip.name}`}
              >
                <span className="mytrip__trip-art" aria-hidden="true">
                  <Icon name={kind === SERVANTS ? 'servant' : 'calendar'} size={62} />
                </span>
                <span className="mytrip__trip-name">{trip.name}</span>
              </button>

              {manager && (
                <IconButton
                  className="mytrip__trip-edit"
                  icon={<Icon name="edit" size={15} />}
                  label={`تعديل ${trip.name}`}
                  onClick={() => openEdit(trip)}
                />
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && !error && (
        <div className="mytrip__footer">
          <Button
            variant="ghost"
            size="sm"
            className="mytrip__old-toggle"
            icon={<Icon name={viewingInactive ? 'refresh' : 'history'} size={15} />}
            onClick={() => setStatus(viewingInactive ? 'active' : 'inactive')}
          >
            {viewingInactive ? 'العودة للرحلات النشطة' : 'الرحلات القديمة (INACTIVE)'}
          </Button>
        </div>
      )}

      {formOpen &&
        (kind === SERVANTS ? (
          <ServantTripDialog
            key={editingTrip?.id ?? 'new'}
            trip={editingTrip}
            onClose={() => setFormOpen(false)}
            onSaved={handleSaved}
          />
        ) : (
          <TripDialog
            key={editingTrip?.id ?? 'new'}
            trip={editingTrip}
            classes={classes}
            canChooseClass={canPickClass}
            onClose={() => setFormOpen(false)}
            onSaved={handleSaved}
          />
        ))}
    </>
  )
}
