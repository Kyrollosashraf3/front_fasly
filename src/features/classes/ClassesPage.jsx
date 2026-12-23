import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../context/TitleContext'
import { Icon } from '../../components/ui/Icon'
import { Select } from '../../components/ui/Field'
import { EmptyState, Loading } from '../../components/ui/States'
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
  const { classes, classReady, can, user } = useAuth()
  const isMgr = can.manageClasses(user)

  // فلتر السنة الدراسية: 'all' = كل السنين.
  const [year, setYear] = useState('all')
  const years = useMemo(
    () => [...new Set(classes.map((c) => c.academic_year).filter(Boolean))].sort().reverse(),
    [classes],
  )
  const shown = year === 'all' ? classes : classes.filter((c) => c.academic_year === year)

  return (
    <>
      <div className="page-head">
        <div>
          <div className="page-head__sub">
            {classReady ? `${shown.length} فصل` : ' '}
            {year !== 'all' ? ` في ${year}` : ''}
          </div>
        </div>
        <div className="page-head__actions">
          {years.length > 0 && (
            <Select
              value={year}
              onChange={(event) => setYear(event.target.value)}
              aria-label="فلتر السنة الدراسية"
            >
              <option value="all">كل السنوات الدراسية</option>
              {years.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          )}
          {isMgr && <ClassDialog />}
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
                  <span className="module-card__desc">{c.academic_year}</span>
                )}
              </span>
              {isMgr && <ClassDialog class={c} trigger="icon" />}
            </div>
          ))}
        </div>
      )}
    </>
  )
}
