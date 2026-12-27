import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../context/TitleContext'
import { useToast } from '../../context/ToastContext'
import { Icon } from '../../components/ui/Icon'
import { Select } from '../../components/ui/Field'
import { EmptyState, Loading } from '../../components/ui/States'
import { ClassAPI } from '../../lib/endpoints'
import { copticYearLabel } from '../../lib/format'
import { ClassDialog } from './ClassDialog'
import '../home/home.css'
import './class.css'

/**
 * ClassesPage — the class catalogue as *management*, not navigation.
 *
 * A super admin sees every class at once on the module pages (each with its own
 * class filter), so the class list is no longer a way to pick a working class.
 * This page is only here to add a class or fix its name / academic year.
 */
export default function ClassesPage() {
  usePageTitle('الفصول')
  const { allClasses: classes, classReady, can, user, isSuperAdmin, refreshClasses } = useAuth()
  const toast = useToast()
  const isMgr = can.manageClasses(user)

  // فلتر السنة الدراسية: 'all' = كل السنين، '' = لسه بيحدد السنة الحالية.
  const [year, setYear] = useState('')
  const [yearOptions, setYearOptions] = useState([])
  const [currentYear, setCurrentYear] = useState('')
  const [savingYear, setSavingYear] = useState(false)

  const loadYears = useCallback(async () => {
    try {
      const res = await ClassAPI.years()
      const list = res?.years || []
      const active = res?.current_year || ''
      setYearOptions(list)
      setCurrentYear(active)
      setYear((prev) =>
        prev && (prev === 'all' || list.includes(prev)) ? prev : active || 'all',
      )
    } catch {
      setYear((prev) => prev || 'all')
    }
  }, [])

  useEffect(() => {
    loadYears()
  }, [loadYears])

  const years = useMemo(() => {
    const set = new Set(yearOptions)
    classes.forEach((c) => {
      if (c.academic_year) set.add(c.academic_year)
    })
    if (year && year !== 'all') set.add(year)
    return [...set].sort().reverse()
  }, [yearOptions, classes, year])

  const afterChange = useCallback(() => {
    refreshClasses()
    loadYears()
  }, [refreshClasses, loadYears])

  const pickCurrentYear = async (event) => {
    const next = event.target.value
    if (!next || next === currentYear) return
    setSavingYear(true)
    try {
      const res = await ClassAPI.setCurrentYear(next)
      const list = res?.years || yearOptions
      const active = res?.current_year || next
      setYearOptions(list)
      setCurrentYear(active)
      setYear(active)
      toast.success(`السنة الحالية بقت ${active}.`)
    } catch (err) {
      toast.error(err)
    } finally {
      setSavingYear(false)
    }
  }

  const shown = year === 'all' || !year ? classes : classes.filter((c) => c.academic_year === year)

  return (
    <>
      <div className="page-head">
        <div>
          <div className="page-head__sub">
            {classReady ? `${shown.length} فصل` : ' '}
            {year && year !== 'all' ? ` في ${copticYearLabel(year)}` : ''}
          </div>
        </div>
        <div className="page-head__actions">
          {isSuperAdmin && years.length > 0 && (
            <label className="classes-current-year">
              <span>السنة الحالية</span>
              <Select
                value={currentYear}
                onChange={pickCurrentYear}
                disabled={savingYear}
                aria-label="السنة الحالية"
              >
                {currentYear && !years.includes(currentYear) && (
                  <option value={currentYear}>{copticYearLabel(currentYear)}</option>
                )}
                {years.map((item) => (
                  <option key={item} value={item}>
                    {copticYearLabel(item)}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {years.length > 0 && (
            <Select
              value={year || 'all'}
              onChange={(event) => setYear(event.target.value)}
              aria-label="فلتر السنة الدراسية"
            >
              <option value="all">كل السنوات الدراسية</option>
              {years.map((item) => (
                <option key={item} value={item}>
                  {copticYearLabel(item)}
                </option>
              ))}
            </Select>
          )}
          {isMgr && <ClassDialog onSaved={afterChange} />}
        </div>
      </div>

      {!classReady ? (
        <Loading label="جارٍ تحميل الفصول..." />
      ) : shown.length === 0 ? (
        <EmptyState
          icon="list"
          title={classes.length === 0 ? 'مفيش فصول' : 'مفيش فصول في السنة دي'}
          message={
            classes.length === 0
              ? 'ضيف أول فصل للبداية.'
              : 'اختار سنة دراسية تانية من الفلتر.'
          }
        />
      ) : (
        <div className="module-grid">
          {shown.map((c) => (
            <div key={c.id} className="module-card">
              <span className="module-card__icon">
                <Icon name="list" size={24} />
              </span>
              <span className="module-card__text">
                <span className="module-card__label">{c.name}</span>
                {c.academic_year && (
                  <span className="module-card__desc">{copticYearLabel(c.academic_year)}</span>
                )}
              </span>
              {isMgr && <ClassDialog class={c} onSaved={afterChange} trigger="icon" />}
            </div>
          ))}
        </div>
      )}
    </>
  )
}
