import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../context/TitleContext'
import { Icon } from '../../components/ui/Icon'
import { Loading } from '../../components/ui/States'
import { NavTileSection } from '../../components/layout/NavTiles'
import { accountLinks, classHref, rootLinks } from '../../components/layout/navLinks'
import { userLabel } from '../../lib/constants'
import { ROLE_LABELS } from '../../lib/roles'
import { HomeDashboard } from './HomeDashboard'
import BoyAccountHome from '../boyAccount/BoyAccountHome'
import { InventoryHome } from './InventoryHome'
import './home.css'

/** The day has three faces in Arabic; picking one makes the screen feel lived-in. */
function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'صباح الخير'
  if (hour < 17) return 'نهارك سعيد'
  return 'مساء الخير'
}

/**
 * HomeHero — who is looking, and at which class.
 * The only chrome on this screen; everything else is numbers.
 */
function HomeHero({ name, role, className }) {
  return (
    <section className="home-hero">
      <div className="home-hero__hello">{greeting()}</div>
      <div className="home-hero__name">{name}</div>
      <div className="home-hero__meta">
        {role && <span className="home-hero__chip">{role}</span>}
        {className && (
          <span className="home-hero__chip home-hero__chip--gold">
            <Icon name="home" size={13} />
            {className}
          </span>
        )}
      </div>
    </section>
  )
}

/**
 * HomePage — the service, not the menu.
 *
 * A staff login lands on his own numbers: the week that just went and the
 * church year so far, for his group as a servant or his class as an amin. The
 * doors to every module live in the phone's «القائمة» sheet and the desktop
 * sidebar, so the home screen never has to repeat them.
 */
export default function HomePage() {
  usePageTitle('الرئيسية')
  const { user, classes, classReady, isBoy, classLabel, currentRole, can, hasFeature } =
    useAuth()

  // The secretary and the teaching-aids keeper work outside the class: their
  // home is the two doors they actually use, not the boys' week.
  const focused = currentRole === 'assistant' || currentRole === 'inventory_assistant'
  // The storekeeper reads a light summary of the store; a class servant who
  // orders from it needs one clear button, not the whole module on his home.
  const inventoryKeeper = currentRole === 'inventory_assistant'
  const mayRequestItem = can.requestInventory(user) && !can.manageInventory(user)
  const focusedLinks = focused
    ? rootLinks({ user, isBoy, can, classes, role: currentRole, hasFeature }).filter(
        (link) => link.to !== '/',
      )
    : []

  const single = classReady && classes.length === 1
  const myClassId = single ? String(classes[0].id) : null

  return (
    <>
      <HomeHero
        name={userLabel(user)}
        role={ROLE_LABELS[currentRole] || ROLE_LABELS[user?.role] || ''}
        className={myClassId ? classLabel(myClassId) : ''}
      />

      {!classReady ? (
        <div className="home-loading">
          <Loading label="جارٍ التحميل..." />
        </div>
      ) : isBoy ? (
        <div className="home-sections">
          <BoyAccountHome />
          <NavTileSection label="حسابي" items={accountLinks} />
        </div>
      ) : focused ? (
        <div className="home-sections">
          {inventoryKeeper && <InventoryHome />}
          <NavTileSection label="اختصاراتي" items={focusedLinks} />
          <NavTileSection label="حسابي" items={accountLinks} />
        </div>
      ) : classes.length === 0 ? (
        <div className="state-block state-block--inline">
          <div className="state-block__icon">
            <Icon name="list" size={28} />
          </div>
          <div className="state-block__title">مفيش فصول</div>
          <div className="state-block__msg">لسه مفيش فصول متاحة لحسابك.</div>
        </div>
      ) : (
        <>
          {mayRequestItem && (
            <div className="home-quick">
              <Link to="/inventory" className="btn btn-accent btn-sm">
                اطلب وسيلة إيضاح
              </Link>
            </div>
          )}
          <HomeDashboard
            followUpHref={myClassId ? classHref(myClassId, 'followup') : '/followup'}
          />
        </>
      )}
    </>
  )
}
