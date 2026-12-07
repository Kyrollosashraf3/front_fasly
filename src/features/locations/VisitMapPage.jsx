import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { usePageTitle } from '../../context/TitleContext'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { BoyAPI, LocationAPI, TeacherAPI } from '../../lib/endpoints'
import { getCurrentPosition, hasCoordinates } from '../../lib/geo'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Tabs } from '../../components/ui/Toolbar'
import { Loading, ErrorState, EmptyState } from '../../components/ui/States'
import './locations.css'

const egyptIcon = (color = '#1f4d7a', label = '') =>
  L.divIcon({
    className: 'visit-marker',
    html: `<div class="visit-marker__pin" style="--marker:${color}"><span>${label}</span></div>`,
    iconSize: [38, 46],
    iconAnchor: [19, 46],
  })

function contactLink(url, label, iconPath, className, external = false) {
  const link = document.createElement('a')
  link.href = url
  link.className = className
  if (external) {
    link.target = '_blank'
    link.rel = 'noreferrer'
  }
  link.setAttribute('aria-label', label)

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', '18')
  svg.setAttribute('height', '18')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.8')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  iconPath.split('M').filter(Boolean).forEach((part) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', `M${part}`)
    svg.append(path)
  })
  link.append(svg, document.createTextNode(label))
  return link
}

function popupContent(house) {
  const popup = document.createElement('div')
  popup.className = 'visit-popup'
  const name = document.createElement('strong')
  name.textContent = house.person_name || house.boy_name || house.teacher_name || '—'
  popup.append(name)

  if (house.address) {
    const address = document.createElement('div')
    address.textContent = house.address
    popup.append(address)
  }
  const phone = house.phone || house.phone_2
  if (phone) {
    const number = document.createElement('div')
    number.textContent = phone
    popup.append(number)
  }

  const actions = document.createElement('div')
  actions.className = 'visit-popup__actions'
  if (house.call_url) {
    actions.append(
      contactLink(
        house.call_url,
        'اتصال',
        'M7.5 3.5h-3A1.5 1.5 0 0 0 3 5c0 8.8 7.2 16 16 16a1.5 1.5 0 0 0 1.5-1.5v-3l-4.5-1.5-2 2a13.4 13.4 0 0 1-6.5-6.5l2-2L7.5 3.5Z',
        'visit-popup__contact',
      ),
    )
  }
  if (house.whatsapp_url) {
    actions.append(
      contactLink(
        house.whatsapp_url,
        'واتساب',
        'M12 3.2A8.8 8.8 0 0 0 3.2 12c0 1.6.4 3 1.2 4.3L3.2 20.8l4.5-1.2a8.8 8.8 0 0 0 4.3 1.2 8.8 8.8 0 0 0 8.8-8.8A8.8 8.8 0 0 0 12 3.2ZM9 8.1c.2-.4.4-.4.6-.4h.4c.2 0 .4 0 .5.3l.7 1.7c0 .2 0 .4-.2.5l-.5.6c.4.9 1.1 1.6 2 2l.6-.6c.2-.2.3-.2.5-.1l1.7.7c.2.1.3.2.3.4v.5c0 .3-.2.5-.5.6-1.7.6-3.6-.1-5-1.5-1.4-1.4-2.1-3.3-1.4-5 .1-.3.2-.5.3-.7Z',
        'visit-popup__contact visit-popup__contact--wa',
        true,
      ),
    )
  }
  if (actions.childNodes.length) popup.append(actions)
  return popup
}

export default function VisitMapPage() {
  const { classId } = useParams()
  const [searchParams] = useSearchParams()
  const { classes, classLabel, can, user } = useAuth()
  const toast = useToast()

  const mapRef = useRef(null)
  const mapCardRef = useRef(null)
  const mapObject = useRef(null)
  const layers = useRef([])
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [locating, setLocating] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [filtersReady, setFiltersReady] = useState(false)
  const [boys, setBoys] = useState([])
  const [teachers, setTeachers] = useState([])
  const [optionsError, setOptionsError] = useState(null)
  const [origin, setOrigin] = useState(null)
  const [selectedClassId, setSelectedClassId] = useState(() => searchParams.get('class_id') || '')
  const [personType, setPersonType] = useState(() =>
    searchParams.get('person_type') === 'teachers' ? 'teachers' : 'boys',
  )
  const effectiveClassId = classId || selectedClassId
  const records = personType === 'teachers' ? teachers : boys
  const [filters, setFilters] = useState({
    teacherId: '',
    name: '',
    zone: '',
    address: '',
  })
  const [filtersApplied, setFiltersApplied] = useState(false)
  usePageTitle(
    `${personType === 'teachers' ? 'خريطة افتقاد الخدام' : 'خريطة الافتقاد'}${classId ? ` — ${classLabel(classId)}` : ''}`,
  )

  useEffect(() => {
    if (classId) setSelectedClassId('')
  }, [classId])

  useEffect(() => {
    let active = true
    setFiltersReady(false)
    setFilters((current) => ({ ...current, teacherId: '', zone: '', address: '' }))
    setOrigin(null)
    setData(null)
    setFiltersApplied(false)
    setError(null)
    Promise.all([
      BoyAPI.list(effectiveClassId ? { class_id: Number(effectiveClassId) } : undefined),
      TeacherAPI.list(effectiveClassId ? { class_id: Number(effectiveClassId) } : undefined),
    ])
      .then(([boyRows, teacherRows]) => {
        if (!active) return
        setBoys(boyRows)
        setTeachers(teacherRows)
        setOptionsError(null)
      })
      .catch((err) => {
        if (active) setOptionsError(err)
      })
      .finally(() => {
        if (active) setFiltersReady(true)
      })
    return () => {
      active = false
    }
  }, [classId, effectiveClassId])

  useEffect(() => {
    const onFullscreenChange = () =>
      setIsFullscreen(document.fullscreenElement === mapCardRef.current)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  const zones = useMemo(
    () => [
      ...new Set(
        records.flatMap((person) =>
          personType === 'boys'
            ? [String(person.zone ?? '').trim()]
            : [
                String(person.zone ?? '').trim(),
                ...(person.address || '')
                  .split(/[،,]/)
                  .map((part) => part.trim())
                  .filter((part) => part && !/^(عمارة|منزل|رقم)/.test(part)),
              ],
        ).filter(Boolean),
      ),
    ].sort(),
    [records, personType],
  )
  const addressSuggestions = useMemo(() => {
    const query = filters.address.trim().toLocaleLowerCase()
    if (!query) return []
    return [
      ...new Set(
        records
          .filter((person) =>
            !filters.zone ||
            person.zone === filters.zone ||
            person.address?.toLocaleLowerCase().includes(filters.zone.toLocaleLowerCase()),
          )
          .map((person) => person.address)
          .filter((address) => address && address.toLocaleLowerCase().includes(query)),
      ),
    ].slice(0, 6)
  }, [records, filters.address, filters.zone])

  const load = async (position = origin) => {
    setLoading(true)
    setError(null)
    try {
      const selectedTeacher = filters.teacherId
      const next = await LocationAPI.route({
        latitude: position?.latitude,
        longitude: position?.longitude,
        scope: selectedTeacher ? 'group' : effectiveClassId ? 'class' : 'all',
        teacher_id: selectedTeacher || undefined,
        class_id: effectiveClassId ? Number(effectiveClassId) : undefined,
        name: filters.name.trim() || undefined,
        zone: filters.zone || undefined,
        address: filters.address.trim() || undefined,
        person_type: personType,
      })
      setData(next)
      setFiltersApplied(true)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }

  const locate = async () => {
    setLocating(true)
    try {
      const position = await getCurrentPosition()
      setOrigin(position)
      await load(position)
      toast.success('تم تحديث موقعك ومسار الافتقاد.')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLocating(false)
    }
  }

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement === mapCardRef.current) {
        await document.exitFullscreen()
      } else {
        await mapCardRef.current?.requestFullscreen()
      }
    } catch {
      toast.error('تعذر فتح الخريطة بملء الشاشة.')
    }
  }

  useEffect(() => {
    if (!mapRef.current || !data) return undefined

    if (mapObject.current && mapObject.current.getContainer() !== mapRef.current) {
      mapObject.current.remove()
      mapObject.current = null
      layers.current = []
    }

    if (!mapObject.current) {
      mapObject.current = L.map(mapRef.current, { zoomControl: true })
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
      }).addTo(mapObject.current)
    }

    layers.current.forEach((layer) => layer.remove())
    layers.current = []

    if (data.origin) {
      const start = L.marker([data.origin.latitude, data.origin.longitude], {
        icon: egyptIcon('#b58b2b', 'أنا'),
        zIndexOffset: 1000,
      })
        .bindPopup('موقع الخادم الحالي')
        .addTo(mapObject.current)
      layers.current.push(start)
    }

    data.houses.forEach((house, index) => {
      if (!hasCoordinates(house)) return
      const marker = L.marker([house.latitude, house.longitude], {
        icon: egyptIcon(index === 0 ? '#25a244' : '#1f4d7a', String(index + 1)),
      })
        .bindPopup(popupContent(house))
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
    else mapObject.current.setView([30.1971163, 31.3534442], 14)

    return undefined
  }, [data])

  useEffect(() => {
    if (!isFullscreen || !mapObject.current) return undefined
    const timer = window.setTimeout(() => mapObject.current?.invalidateSize(), 150)
    return () => window.clearTimeout(timer)
  }, [isFullscreen])

  useEffect(
    () => () => {
      if (mapObject.current) {
        mapObject.current.remove()
        mapObject.current = null
      }
    },
    [],
  )

  const setFilter = (key) => (event) =>
    setFilters((current) => ({ ...current, [key]: event.target.value }))
  const changePersonType = (next) => {
    setPersonType(next)
    setFilters({ teacherId: '', name: '', zone: '', address: '' })
    setOrigin(null)
    setData(null)
    setFiltersApplied(false)
    setError(null)
  }
  const personLabel = personType === 'teachers' ? 'خادم' : 'ولد'

  return (
    <>
      <div className="page-head">
        <div>
          <div className="page-head__sub">
            {data
              ? `${data.summary.located} ${personType === 'teachers' ? 'خادم محدد' : 'بيت محدد'} · ${data.summary.unlocated} يحتاج موقع`
              : 'اختار نطاق الافتقاد والفلاتر قبل عرض الخريطة'}
          </div>
        </div>
        {filtersApplied && (
          <Button
            variant="primary"
            loading={locating}
            icon={<Icon name="navigate" size={16} />}
            onClick={locate}
          >
            استخدم موقعي
          </Button>
        )}
      </div>

      {optionsError ? (
        <ErrorState error={optionsError} onRetry={() => window.location.reload()} />
      ) : !filtersReady ? (
        <Loading label="جارٍ تحميل فلاتر الخريطة..." />
      ) : (
        <>
          {can.writeDirectory(user) && (
            <Tabs
              value={personType}
              onChange={changePersonType}
              options={[
                { value: 'boys', label: 'خريطة الأولاد' },
                { value: 'teachers', label: 'خريطة الخدام' },
              ]}
            />
          )}
          <form
            className="visit-filters"
            onSubmit={(event) => {
              event.preventDefault()
              load()
            }}
          >
            <Field label={personType === 'teachers' ? 'الخادم' : 'مجموعة الخادم'}>
              <Select
                value={filters.teacherId}
                onChange={setFilter('teacherId')}
                searchable
                searchPlaceholder="ابحث باسم الخادم..."
                placeholder={personType === 'teachers' ? 'كل الخدام' : 'كل الخدام / الفصل'}
              >
                <option value="">{personType === 'teachers' ? 'كل الخدام' : 'كل الخدام / الفصل'}</option>
                {teachers
                  .filter((teacher) => personType === 'teachers' || teacher.class_id)
                  .map((teacher) => (
                    <option key={teacher.assignmentId} value={teacher.assignmentId}>
                      {teacher.fullName}
                    </option>
                  ))}
              </Select>
            </Field>
            {!classId && (
              <Field label="الفصل">
                <Select
                  value={selectedClassId}
                  onChange={(event) => {
                    setSelectedClassId(event.target.value)
                    setFilters((current) => ({ ...current, teacherId: '' }))
                  }}
                >
                  <option value="">كل الفصول</option>
                  {classes.map((schoolClass) => (
                    <option key={schoolClass.id} value={schoolClass.id}>
                      {schoolClass.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label={`بحث باسم ${personLabel}`}>
              <Input value={filters.name} onChange={setFilter('name')} placeholder="اكتب جزءًا من الاسم..." />
            </Field>
            <Field label={personType === 'boys' ? 'المنطقة' : 'المنطقة / الشارع'}>
              <Select value={filters.zone} onChange={setFilter('zone')}>
                <option value="">كل المناطق</option>
                {zones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
              </Select>
            </Field>
            <Field label="العنوان">
              <Input
                value={filters.address}
                onChange={setFilter('address')}
                placeholder="اكتب جزءًا من العنوان..."
                autoComplete="off"
              />
              {addressSuggestions.length > 0 && (
                <div className="visit-address-suggestions" role="listbox" aria-label="اقتراحات العنوان">
                  {addressSuggestions.map((address) => (
                    <button
                      type="button"
                      role="option"
                      key={address}
                      onClick={() => setFilters((current) => ({ ...current, address }))}
                    >
                      {address}
                    </button>
                  ))}
                </div>
              )}
            </Field>
            <div className="visit-filters__actions">
              <Button type="submit" variant="primary" loading={loading} icon={<Icon name="search" size={15} />}>
                اعرض الخريطة
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setFilters({ teacherId: '', name: '', zone: '', address: '' })
                  setOrigin(null)
                  setData(null)
                  setFiltersApplied(false)
                  setError(null)
                }}
              >
                مسح الفلاتر
              </Button>
            </div>
          </form>

          {loading ? (
            <Loading label="جارٍ تجهيز الخريطة والمسار..." />
          ) : error ? (
            <ErrorState error={error} onRetry={() => load()} />
          ) : !filtersApplied ? (
            <EmptyState
              icon="navigate"
              title="الخريطة جاهزة للفلاتر"
              message={`اختار ${personType === 'teachers' ? 'الخادم' : 'مجموعة الخادم'} أو ابحث بالاسم والمنطقة والعنوان، ثم اعرض الخريطة.`}
            />
          ) : (
            <div className="visit-layout">
              <section className="visit-map-card" ref={mapCardRef}>
                <div className="visit-map-toolbar">
                  <span>{data.houses.length} {personType === 'teachers' ? 'خادم' : 'بيت'} على المسار</span>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Icon name={isFullscreen ? 'close' : 'fullscreen'} size={15} />}
                    onClick={toggleFullscreen}
                  >
                    {isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
                  </Button>
                </div>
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
                  <EmptyState
                    icon="navigate"
                    title={personType === 'teachers' ? 'لا يوجد خدام في الفلتر' : 'لا يوجد بيوت في الفلتر'}
                    message="جرّب تغيير البحث أو المنطقة."
                  />
                ) : (
                  <ol className="visit-route__list">
                    {data.houses.map((house, index) => (
                      <li className="visit-stop" key={house.person_id ?? house.boy_id}>
                        <span className="visit-stop__order">{index + 1}</span>
                        <span className="visit-stop__body">
                          <span className="visit-stop__name">{house.person_name || house.boy_name || house.teacher_name}</span>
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
                    <div className="visit-unlocated__title">
                      {personType === 'teachers' ? 'خدام بلا موقع' : 'بيوت بلا موقع'}
                    </div>
                    {data.unlocated.map((house) => (
                      <span className="visit-unlocated__chip" key={house.person_id ?? house.boy_id}>
                        {house.person_name || house.boy_name || house.teacher_name}
                      </span>
                    ))}
                  </div>
                )}
              </aside>
            </div>
          )}
        </>
      )}
    </>
  )
}
