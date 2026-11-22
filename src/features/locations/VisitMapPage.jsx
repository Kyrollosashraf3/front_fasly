import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { usePageTitle } from '../../context/TitleContext'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { LocationAPI } from '../../lib/endpoints'
import { getCurrentPosition, hasCoordinates } from '../../lib/geo'
import { Button, IconButton } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { Loading, ErrorState, EmptyState } from '../../components/ui/States'
import './locations.css'

const egyptIcon = (color = '#1f4d7a', label = '') =>
  L.divIcon({
    className: 'visit-marker',
    html: `<div class="visit-marker__pin" style="--marker:${color}">${label}</div>`,
    iconSize: [38, 46],
    iconAnchor: [19, 46],
  })

export default function VisitMapPage() {
  const { classId } = useParams()
  const { classes, classLabel } = useAuth()
  const toast = useToast()
  usePageTitle(classId ? `خريطة الافتقاد — ${classLabel(classId)}` : 'خريطة الافتقاد')

  const mapRef = useRef(null)
  const mapObject = useRef(null)
  const layers = useRef([])
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [locating, setLocating] = useState(false)

  const load = async (position) => {
    setLoading(true)
    setError(null)
    try {
      const next = await LocationAPI.route({
        latitude: position?.latitude,
        longitude: position?.longitude,
        scope: classId ? 'class' : 'all',
        class_id: classId ? Number(classId) : undefined,
      })
      setData(next)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId])

  const locate = async () => {
    setLocating(true)
    try {
      const position = await getCurrentPosition()
      await load(position)
      toast.success('تم تحديث موقعك ومسار الافتقاد.')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLocating(false)
    }
  }

  useEffect(() => {
    if (!mapRef.current || !data) return undefined

    if (!mapObject.current) {
      mapObject.current = L.map(mapRef.current, { zoomControl: true })
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
      }).addTo(mapObject.current)
    }

    layers.current.forEach((layer) => layer.remove())
    layers.current = []

    if (data.origin) {
      const origin = L.marker([data.origin.latitude, data.origin.longitude], {
        icon: egyptIcon('#b58b2b', 'أنا'),
        zIndexOffset: 1000,
      })
        .bindPopup('<b>موقع الخادم الحالي</b>')
        .addTo(mapObject.current)
      layers.current.push(origin)
    }

    data.houses.forEach((house, index) => {
      if (!hasCoordinates(house)) return
      const phone = house.phone || house.phone_2
      const popup = [
        `<b>${house.boy_name}</b><br/>`,
        house.address ? `${house.address}<br/>` : '',
        phone ? `${phone}<br/>` : '',
        house.whatsapp_url ? `<a href="${house.whatsapp_url}" target="_blank" rel="noreferrer">واتساب</a>` : '',
        house.call_url ? ` <a href="${house.call_url}">اتصال</a>` : '',
      ].join('')
      const marker = L.marker([house.latitude, house.longitude], {
        icon: egyptIcon(index === 0 ? '#25a244' : '#1f4d7a', String(index + 1)),
      })
        .bindPopup(popup)
        .addTo(mapObject.current)
      layers.current.push(marker)
    })

    if (data.polyline?.length > 1) {
      const line = L.polyline(data.polyline, {
        color: '#1f4d7a',
        weight: 5,
        opacity: 0.82,
        dashArray: '10 8',
      }).addTo(mapObject.current)
      layers.current.push(line)

      data.legs.forEach((leg) => {
        if (!leg.to_latitude || !leg.to_longitude) return
        const bearing =
          (Math.atan2(
            leg.to_longitude - leg.from_longitude,
            leg.to_latitude - leg.from_latitude,
          ) * 180) /
          Math.PI
        const arrow = L.marker([leg.to_latitude, leg.to_longitude], {
          icon: L.divIcon({
            className: 'route-arrow',
            html: `<div style="transform:rotate(${bearing}deg)">➤</div>`,
            iconSize: [20, 20],
            iconAnchor: [10, 10],
          }),
          zIndexOffset: 900,
        }).addTo(mapObject.current)
        layers.current.push(arrow)
      })
    }

    const points = data.houses
      .filter(hasCoordinates)
      .map((house) => [house.latitude, house.longitude])
    if (data.origin) points.push([data.origin.latitude, data.origin.longitude])
    if (points.length) mapObject.current.fitBounds(points, { padding: [40, 40], maxZoom: 15 })

    return () => {}
  }, [data])

  useEffect(() => () => {
    if (mapObject.current) {
      mapObject.current.remove()
      mapObject.current = null
    }
  }, [])

  return (
    <>
      <div className="page-head">
        <div>
          <div className="page-head__sub">
            {data ? `${data.summary.located} بيت محدد · ${data.summary.unlocated} يحتاج موقع` : 'مسار زيارات البيوت'}
          </div>
        </div>
        <Button variant="primary" loading={locating} icon={<Icon name="navigate" size={16} />} onClick={locate}>
          استخدم موقعي
        </Button>
      </div>

      {loading ? <Loading label="جارٍ تجهيز الخريطة والمسار..." /> : error ? (
        <ErrorState error={error} onRetry={() => load()} />
      ) : (
        <div className="visit-layout">
          <section className="visit-map-card">
            <div ref={mapRef} className="visit-map" />
          </section>

          <aside className="visit-route-card">
            <div className="visit-route__head">
              <div>
                <div className="visit-route__title">ترتيب الافتقاد</div>
                <div className="visit-route__meta">
                  {data.total_distance_km} كم · {data.total_walk_minutes} دقيقة مشي
                </div>
              </div>
              <span className="visit-route__count">{data.houses.length}</span>
            </div>

            {data.houses.length === 0 ? (
              <EmptyState icon="navigate" title="لا يوجد بيوت في النطاق" message="حدّد فصلًا أو أضف مواقع للأولاد." />
            ) : (
              <ol className="visit-route__list">
                {data.houses.map((house, index) => (
                  <li className="visit-stop" key={house.boy_id}>
                    <span className="visit-stop__order">{index + 1}</span>
                    <span className="visit-stop__body">
                      <span className="visit-stop__name">{house.boy_name}</span>
                      <span className="visit-stop__address">{house.address || house.zone || 'عنوان غير مسجل'}</span>
                    </span>
                    <span className="visit-stop__actions">
                      {house.whatsapp_url && (
                        <a className="visit-contact visit-contact--wa" href={house.whatsapp_url} target="_blank" rel="noreferrer" aria-label="واتساب">
                          <Icon name="whatsapp" size={17} />
                        </a>
                      )}
                      {house.call_url && (
                        <a className="visit-contact" href={house.call_url} aria-label="اتصال">
                          <Icon name="phone" size={17} />
                        </a>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            )}

            {data.unlocated.length > 0 && (
              <div className="visit-unlocated">
                <div className="visit-unlocated__title">بيوت بلا موقع</div>
                {data.unlocated.map((house) => (
                  <span className="visit-unlocated__chip" key={house.boy_id}>{house.boy_name}</span>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  )
}
