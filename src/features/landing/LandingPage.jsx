import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { SaaPlanAPI } from '../../lib/endpoints'
import { Icon } from '../../components/ui/Icon'
import { DownloadApps } from '../../components/ui/DownloadApps'
import logo from '../../assets/logo.png'
import nourHero from '../../assets/nour/nour-hero.png'
import nourPoint from '../../assets/nour/nour-point-color.png'
import nourWave from '../../assets/nour/nour-wave.png'
import shotAttendance from '../../assets/landing-screens/mobile/attendance.webp'
import shotFollowup from '../../assets/landing-screens/mobile/followup.webp'
import shotCompetitions from '../../assets/landing-screens/mobile/competitions.webp'
import shotButtons from '../../assets/landing-screens/desktop/buttons.webp'
import shotTokens from '../../assets/landing-screens/desktop/tokens.webp'
import shotTeams from '../../assets/landing-screens/desktop/teams.webp'
import shotHistory from '../../assets/landing-screens/mobile/history.webp'
import shotPerformance from '../../assets/landing-screens/desktop/performance.webp'
import './landing.css'

/* ----------------------------------------------------------------- contact */
const WHATSAPP = 'https://wa.me/201281875199'
const PORTFOLIO = 'https://kero.up.railway.app/portfolio/'
const LINKEDIN = 'https://www.linkedin.com/in/kyrollos-ashraf'
const GITHUB = 'https://github.com/Kyrollosashraf3'
const EMAIL = 'kerlosashraf33@gmail.com'
const PHONE = '+201281875199'

const waLink = (message) => `${WHATSAPP}?text=${encodeURIComponent(message)}`

const CONTACTS = [
  {
    icon: 'whatsapp',
    label: 'واتساب',
    value: PHONE,
    href: waLink('مرحبا، عايز أعرف أكتر عن نور'),
    primary: true,
    external: true,
  },
  { icon: 'phone', label: 'تليفون', value: PHONE, href: `tel:${PHONE}` },
  { icon: 'mail', label: 'الإيميل', value: EMAIL, href: `mailto:${EMAIL}` },
]

// شاشات قسم «شوف التطبيق»: ٤ موبايل و٤ كمبيوتر.
// الترتيب هنا هو نفسه ترتيب التنقل في الـ lightbox.
const MOBILE_SCREENS = [
  {
    src: shotAttendance,
    caption: 'تحب تاخد الحضور بضعطة ولا ببصمة الوش',
    alt: 'شاشة الحضور بالبصمة واسم الولد وحضور وقداس',
    width: 672,
    height: 1454,
  },
  {
    src: shotFollowup,
    caption: 'نازل افتقاد ؟ بال AI شوف ولادك علي الخريطة',
    alt: 'خريطة الافتقاد بترتيب الزيارات بالذكاء الاصطناعي',
    width: 780,
    height: 1688,
  },
  {
    src: shotCompetitions,
    caption: 'سجل التسميع و الطايو يتنقل تلقائي',
    alt: 'شاشة تسجيل التسميع والطايو في المسابقات',
    width: 780,
    height: 1688,
  },
  {
    src: shotHistory,
    caption: 'من اول ماكان ف اولي ابتدائي لحد مادخل جامعيين',
    alt: 'ملف الولد وتاريخه من أولى ابتدائي لحد الجامعة',
    width: 672,
    height: 1493,
  },
]

const DESKTOP_SCREENS = [
  {
    src: shotButtons,
    caption: 'كل مشكلة هتلاقيلها زرار',
    alt: 'لوحة نور وفيها زرار لكل مشكلة في الخدمة',
    width: 1280,
    height: 800,
  },
  {
    src: shotTokens,
    caption: 'محافظ الطايو ومكافآت المسابقات',
    alt: 'شاشة محافظ الطايو ومكافآت المسابقات',
    width: 1280,
    height: 800,
  },
  {
    src: shotTeams,
    caption: 'قسم الفصل لكذا فريق ينافسو بعض',
    alt: 'شاشة فرق الفصل وترتيب الفرق بالطايو',
    width: 1280,
    height: 800,
  },
  {
    src: shotPerformance,
    caption: 'كل التقارير الي بتتعب فيها هتلاقيها في مكان واحد',
    alt: 'لوحة التقارير بنسب الحضور والافتقاد والقداس',
    width: 1344,
    height: 756,
  },
]

const ALL_SCREENS = [...MOBILE_SCREENS, ...DESKTOP_SCREENS]

const FEATURE_GROUPS = [
  {
    title: 'المتابعة',
    text: 'حضور وافتقاد وإشعارات في نفس المكان.',
    items: [
      { icon: 'calendar', title: 'الحضور والغياب', text: 'حضور الاجتماع والقداس يدوي أو ببصمة الوجه، مع حساب المواظبة والغياب المتكرر.' },
      { icon: 'heart', title: 'افتقاد وخط زيارات', text: 'تسجيل الافتقاد الأسبوعي وخريطة طريق لأقرب البيوت للزيارة.' },
      { icon: 'bell', title: 'إشعارات فورية', text: 'رسالة على موبايل الخدام أول ما يفتح الافتقاد أو الغياب.' },
    ],
  },
  {
    title: 'الأشخاص',
    text: 'بيانات الشعب وصورهم وصلاحياتهم في سجل واحد.',
    items: [
      { icon: 'boys', title: 'سجل الشعب', text: 'بيانات كاملة لكل ولد وخادم: رقم قومي، مهارات، ملاحظات المتابعة.' },
      { icon: 'camera', title: 'صور الأولاد', text: 'ارفع صور متعددة لكل ولد، وصورته تظهر في القوائم وملف الشخص.' },
      { icon: 'church', title: 'حجز الاعترافات', text: 'الولد أو الخادم يحجز ميعاد اعتراف، وأبونا يتابع الطلبات والمواعيد.' },
      { icon: 'shield', title: 'صلاحيات دقيقة', text: 'كل دور بيشوف شغله بس: خادم، أمين فصل، أمين مرحلة، أبونا.' },
    ],
  },
  {
    title: 'النشاط',
    text: 'الفقرات والمسابقات والطايو والوسائل جاهزة للخدام.',
    items: [
      { icon: 'trophy', title: 'مسابقات وتسميع', text: 'تسجيل التسميع والطايو المستحق لكل ولد ولكل فريق.' },
      { icon: 'gift', title: 'الطايو', text: 'محافظ للأولاد والفرق، وحد سنوي للفصل، ومكافآت المسابقات والتسميع.' },
      { icon: 'note', title: 'فقرات وخطط', text: 'مكتبة فقرات وتوزيعها على الفصول مع خطة كل مرحلة.' },
      { icon: 'grid', title: 'وسائل إيضاح', text: 'مخزن كامل للوسائل: أرصدة، طلبات، تسليمات، واسترجاعات.' },
    ],
  },
  {
    title: 'القيادة',
    text: 'أرقام بتساعد أمين الخدمة ياخد قرار.',
    items: [
      { icon: 'clipboard', title: 'تقييم الخادم', text: 'حضور الخادم، الافتقاد، التحضير، والالتزام الأسبوعي في تقرير واحد.' },
      { icon: 'chart', title: 'تحليلات الأداء', text: 'لوحات للأولاد والخدام والافتقاد، بأرقام واضحة لكل أسبوع.' },
    ],
  },
]

const STEPS = [
  { n: '01', title: 'فعّل حساب الكنيسة', text: 'كلّمنا ونفعّل حساب كنيستك، وكل الناس بتسجّل برقم تليفونها.' },
  { n: '02', title: 'أضف الشعب والخدام', text: 'استيراد من إكسل أو إضافة فردية، وتقسيم الأولاد على الخدام في دقايق.' },
  { n: '03', title: 'اشتغل من الموبايل', text: 'حضور، افتقاد، رحلات ومسابقات — كل ده من نفس الشاشة، أونلاين.' },
]

const PRIVACY = [
  {
    icon: 'shield',
    title: 'مين يشوف إيه',
    text: 'النظام مبني على أدوار: الخادم وأمين الفصل وأمين المرحلة بيشوفوا الفصول المسندة إليهم فقط. أبونا بيشوف خدمة كنيسته، والولد بيشوف بياناته هو فقط.',
  },
  {
    icon: 'grid',
    title: 'البيانات بتتحفظ فين',
    text: 'البيانات محفوظة على سيرفر Railway أونلاين مع دعم ٢٤ ساعة، وإمكانية طلب مسح بيانات الكنيسة من السيرفر واستخراج شيتات Excel احتياطية للكنيسة قبل الحذف.',
  },
]

const FAQ = [
  {
    q: 'نور بيشتغل أونلاين ولا أوفلاين؟',
    a: 'أونلاين. البيانات بتتحفظ على سيرفر الخدمة وبتوصلك مباشرة على كل الأجهزة، فمفيش حفظ محلي على الجهاز.',
  },
  {
    q: 'إيه الأجهزة المتاحة؟',
    a: 'أندرويد وويندوز متاحين دلوقتي من قسم التحميل.',
  },
  {
    q: 'مين يقدر يشوف بيانات الأولاد؟',
    a: 'كل خادم أو أمين بيشوف الفصول المسندة إليه بس. التفاصيل في قسم الخصوصية فوق.',
  },
  {
    q: 'ينفع نجرّبه قبل الاشتراك؟',
    a: 'آه، كلّمنا على واتساب ونظبطلك تجربة على خدمتك.',
  },
  {
    q: 'إزاي نبدأ؟',
    a: 'كلّمنا ونفعّل حساب كنيستك، وبعدها تضيف الشعب والخدام وتشتغل من أول يوم.',
  },
]

// أسماء المميزات زي ما هي في كتالوج الباقات في السيرفر.
const FEATURE_LABELS = {
  people: 'الشعب والأولاد',
  attendance: 'الحضور والغياب',
  follow_up: 'الافتقاد',
  groups: 'مجموعات الافتقاد',
  teams: 'الفرق',
  visits: 'مواعيد الاعتراف',
  trips: 'الرحلات',
  tasks: 'المسابقات والتسميع',
  tokens: 'الطايو والمحافظ',
  inventory: 'وسائل الإيضاح',
  lessons: 'الفقرات والخطط',
  references: 'المراجع',
  promotions: 'الترقية السنوية',
  dashboards: 'التحليلات والتقارير',
  notifications: 'الإشعارات',
  reveal: 'اكشفلي',
  birthdays: 'أعياد الميلاد',
}

const PERIOD_LABELS = { monthly: 'شهري', yearly: 'سنوي' }

const scrollToId = (id) => {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
}

/** Reveal-on-scroll: adds `is-in` once an element enters the viewport. */
function useReveal() {
  const ref = useRef(null)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (!('IntersectionObserver' in window)) {
      node.classList.add('is-in')
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.12 },
    )
    node.querySelectorAll('.lp-reveal').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])
  return ref
}

function SectionHead({ kicker, title, text }) {
  return (
    <div className="lp-head">
      <span className="lp-kicker">{kicker}</span>
      <h2 className="lp-title">{title}</h2>
      {text && <p className="lp-sub">{text}</p>}
    </div>
  )
}

function planFeatures(plan) {
  return (plan.features || [])
    .map((item) => {
      if (typeof item === 'string') return FEATURE_LABELS[item] || null
      return item?.label || FEATURE_LABELS[item?.key] || null
    })
    .filter(Boolean)
}

export default function LandingPage() {
  const reveal = useReveal()
  const [menuOpen, setMenuOpen] = useState(false)
  const [lightbox, setLightbox] = useState(null)
  const touchX = useRef(null)
  const [plans, setPlans] = useState(null) // null = loading
  const [plansError, setPlansError] = useState(false)
  const [period, setPeriod] = useState('monthly')

  useEffect(() => {
    document.title = 'نور — نظام إدارة مدارس الأحد'
    // The public packages come from the same table the admin fills in.
    SaaPlanAPI.publicList()
      .then((rows) => {
        const list = Array.isArray(rows)
          ? rows.filter((plan) => plan && plan.is_active !== false)
          : []
        setPlans(list)
        const periods = [...new Set(list.map((plan) => plan.billing_period).filter(Boolean))]
        if (periods.length && !periods.includes('monthly')) setPeriod(periods[0])
      })
      .catch(() => {
        setPlansError(true)
        setPlans([])
      })
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const closeLightbox = useCallback(() => setLightbox(null), [])
  const stepLightbox = useCallback((direction) => {
    setLightbox((current) => {
      if (current === null) return current
      return (current + direction + ALL_SCREENS.length) % ALL_SCREENS.length
    })
  }, [])

  useEffect(() => {
    if (lightbox === null) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') closeLightbox()
      else if (event.key === 'ArrowLeft') stepLightbox(1)
      else if (event.key === 'ArrowRight') stepLightbox(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightbox, closeLightbox, stepLightbox])

  useEffect(() => {
    if (lightbox === null) return undefined
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [lightbox])

  const activeShot = lightbox === null ? null : ALL_SCREENS[lightbox]

  const NAV_LINKS = [
    ['lp-features', 'المميزات'],
    ['lp-screens', 'شوف التطبيق'],
    ['lp-privacy', 'الخصوصية'],
    ['lp-plans', 'الباقات'],
    ['lp-contact', 'تواصل'],
  ]

  const goTo = (id) => {
    setMenuOpen(false)
    scrollToId(id)
  }

  const loaded = plans !== null
  const availablePeriods = loaded
    ? [...new Set(plans.map((plan) => plan.billing_period).filter(Boolean))]
    : []
  const shownPlans = loaded
    ? plans.filter((plan) => plan.billing_period === period)
    : []
  const noPlans = loaded && !plansError && plans.length === 0

  return (
    <div className="lp" ref={reveal}>
      <header className="lp-nav">
        <button
          type="button"
          className="lp-brand"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <img className="lp-brand__mark" src={logo} alt="نور" width="42" height="42" />
        </button>
        {/* Buttons, not #anchors: the app runs on HashRouter, where an anchor
            would be read as a route change. */}
        <nav className="lp-nav__links" aria-label="روابط الصفحة">
          {NAV_LINKS.map(([id, label]) => (
            <button type="button" key={id} onClick={() => goTo(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="lp-nav__actions">
          <Link to="/login" className="lp-btn">دخول</Link>
          <a className="lp-btn lp-btn--gold" href={waLink('مرحبا، عايز أعرف أكتر عن نور')}>
            <Icon name="whatsapp" size={16} /> <span>كلّمنا واتساب</span>
          </a>
          <button
            type="button"
            className="lp-menu"
            aria-label={menuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            aria-expanded={menuOpen}
            aria-controls="lp-mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} size={20} />
          </button>
        </div>
        {menuOpen && (
          <nav id="lp-mobile-menu" className="lp-nav__mobile" aria-label="روابط الصفحة">
            {NAV_LINKS.map(([id, label]) => (
              <button type="button" key={id} onClick={() => goTo(id)}>
                {label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main id="lp-top">
        {/* ------------------------------------------------------------ hero */}
        <section className="lp-hero">
          <div className="lp-hero__glow" aria-hidden="true" />
          <div className="lp-hero__grid">
            <div className="lp-hero__text lp-reveal">
              <span className="lp-badge">
                <Icon name="sparkles" size={14} /> نظام واحد لأدارة مدارس الاحد
              </span>
              <h1>
                كفاية ورقة و قلم خلاص

                <span> نور جيه</span>
              </h1>
              <p>
                نور بيحللك مشاكل الفصل - كل خدمات الكنيسة مش فصلك بس
              </p>
              <div className="lp-hero__cta">
                <button
                  type="button"
                  className="lp-btn lp-btn--gold lp-btn--lg"
                  onClick={() => scrollToId('lp-downloads')}
                >
                  <Icon name="download" size={18} /> نزّل التطبيق
                </button>
                <a
                  className="lp-btn lp-btn--outline lp-btn--lg"
                  href={waLink('مرحبا، عايز أطلب تجربة لنور على خدمتنا')}
                >
                  <Icon name="whatsapp" size={18} /> اطلب تجربة على واتساب
                </a>
              </div>
            </div>

            <div className="lp-hero__visual">
              <div className="lp-hero__cast">
                <span className="lp-hero__blob" aria-hidden="true" />
                <div className="lp-hero__bubble">
                  <b>أنا نور.</b>
                  <span>جاي اساعدك في مشاكل فصلك</span>
                </div>
                <img
                  className="lp-hero__mascot"
                  src={nourHero}
                  alt="نور، مساعد إدارة مدارس الأحد"
                  width="174"
                  height="323"
                />
                <div className="lp-float lp-float--a">
                  <span className="lp-float__ic"><Icon name="calendar" size={16} /></span>
                  <div><b>حضور الاجتماع</b><small>٢٤ ولد اتسجلوا</small></div>
                  <span className="lp-float__ok">✓</span>
                </div>
                <div className="lp-float lp-float--b">
                  <span className="lp-float__ic lp-float__ic--gold"><Icon name="gift" size={16} /></span>
                  <div><b>طايو  +50</b><small>مكافأة جايالك من اجتماع شباب</small></div>
                </div>
                <div className="lp-float lp-float--c">
                  <span className="lp-float__ic"><Icon name="grid" size={16} /></span>
                  <div><b>وسائل الإيضاح بتقوللك</b><small>تعال استلم طلبك</small></div>
                </div>
                <div className="lp-float lp-float--d">
                  <span className="lp-float__ic lp-float__ic--gold">
                    <Icon name="folder" size={16} />
                    <i className="lp-float__badge">١</i>
                  </span>
                  <div><b>الأمين باعتلك فقرة طقس</b><small>المرجع هنا </small></div>
                </div>
                <div className="lp-float lp-float--e">
                  <span className="lp-float__ic lp-float__ic--red"><Icon name="bell" size={16} /></span>
                  <div><b>نور بيفكرك</b><small>افتقد ميلاد — بقاله أسبوعين غايب</small></div>
                </div>
              </div>
            </div>
          </div>

          {/* -------------------------------------------- download strip */}
          <section id="lp-downloads" className="lp-downloads" aria-label="تحميل التطبيق">
            <span className="lp-downloads__kicker">
              <Icon name="download" size={14} /> حمّل تطبيق نور
            </span>
            <p className="lp-downloads__text">
              نفس حسابك على الموبايل والكمبيوتر. نزّل النسخة المناسبة لجهازك.
            </p>
            <DownloadApps variant="hero" />
          </section>
        </section>

        {/* --------------------------------------------------------- screens */}
        <section id="lp-screens" className="lp-section lp-section--soft lp-screens-section">
          <div className="lp-screens-top">
            <SectionHead
              kicker="شوف التطبيق"
              title="شاشات من جوّه النظام"
              text="جولة سريعة في الشاشات اللي هتشتغل عليها كل يوم. دوس على أي صورة تكبر."
            />
            <div className="lp-screens-guide">
              <img src={nourPoint} alt="" width="154" height="324" loading="lazy" />
              <p><b>أنا نور.</b> و دا جزء صغير من امكانيات التطبيق</p>
            </div>
          </div>

          <div className="lp-shots-group">
            <div className="lp-shots-head">
              <h3>على الموبايل</h3>
              <span>٤ شاشات من التطبيق</span>
            </div>
            <div className="lp-shots lp-shots--mobile">
              {MOBILE_SCREENS.map((screen, index) => (
                <button
                  type="button"
                  className="lp-shot lp-shot--phone"
                  key={screen.src}
                  onClick={() => setLightbox(index)}
                  aria-label={`تكبير صورة: ${screen.caption}`}
                >
                  <span className="lp-shot__frame">
                    <img
                      src={screen.src}
                      alt=""
                      width={screen.width}
                      height={screen.height}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="lp-shot__zoom" aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5M11 8.5v5M8.5 11h5" /></svg>
                    </span>
                  </span>
                  <span className="lp-shot__caption">{screen.caption}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="lp-shots-group">
            <div className="lp-shots-head">
              <h3>على الكمبيوتر</h3>
              <span>٤ شاشات من لوحة التحكم</span>
            </div>
            <div className="lp-shots lp-shots--desktop">
              {DESKTOP_SCREENS.map((screen, index) => (
                <button
                  type="button"
                  className="lp-shot lp-shot--desktop"
                  key={screen.src}
                  onClick={() => setLightbox(MOBILE_SCREENS.length + index)}
                  aria-label={`تكبير صورة: ${screen.caption}`}
                >
                  <span className="lp-shot__frame">
                    <img
                      src={screen.src}
                      alt=""
                      width={screen.width}
                      height={screen.height}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="lp-shot__zoom" aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5M11 8.5v5M8.5 11h5" /></svg>
                    </span>
                  </span>
                  <span className="lp-shot__caption">{screen.caption}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* -------------------------------------------------------- features */}
        <section id="lp-features" className="lp-section lp-section--nour">
          <img
            className="lp-nour-float lp-nour-float--wave"
            src={nourWave}
            alt=""
            aria-hidden="true"
            width="182"
            height="333"
            loading="lazy"
          />
          <SectionHead
            kicker="المميزات"
            title="كل الي خدمتك محتاجاه موجود"
            text="كل زرار اتبنا عشان يحل مشكلة حقيقية "
          />
          <div className="lp-features">
            {FEATURE_GROUPS.flatMap((group) => group.items).map((feature) => (
              <article className="lp-feature" key={feature.title}>
                <span className="lp-feature__icon">
                  <Icon name={feature.icon} size={20} />
                </span>
                <h4>{feature.title}</h4>
                <p>{feature.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* -------------------------------------------------------- audience */}
        <section id="lp-audience" className="lp-section lp-section--soft">
          <div className="lp-audience">
            <div className="lp-audience__intro">
              <span className="lp-kicker">لمين؟</span>
              <h2 className="lp-title">تطبيق لكل الشعب</h2>
              <div className="lp-audience__roles">
                {[
                  'الولد',
                  'الخادم',
                  'أمين الفصل',
                  'أمين المرحلة',
                  'وسائل الإيضاح',
                  'أبونا',
                ].map((role) => (
                  <span className="lp-audience__pill" key={role}>
                    {role}
                  </span>
                ))}
              </div>
            </div>
            <ul className="lp-audience__list">
              <li>مناسب لإدارة كل الخدمات من ابتدائي لجامعيين لاجتماع الخدام والشعب.</li>
              <li>كل أمين بيشوف فصله.</li>
              <li>كل أمين مرحلة بيشوف خدامه.</li>
              <li>وأبونا شايف كل الخدمات.</li>
            </ul>
          </div>
        </section>

        {/* ----------------------------------------------------------- steps */}
        <section className="lp-section lp-section--nour">
          <img
            className="lp-nour-float lp-nour-float--hero"
            src={nourHero}
            alt=""
            aria-hidden="true"
            width="174"
            height="323"
            loading="lazy"
          />
          <SectionHead
            kicker="بيشتغل إزاي"
            title="من التسجيل لأول شيت في نفس اليوم"
            text="مفيش تدريب طويل. الأزرار بتقول اللي بتعمله."
          />
          <div className="lp-steps">
            {STEPS.map((step) => (
              <article className="lp-step" key={step.n}>
                <span className="lp-step__n">{step.n}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* --------------------------------------------------------- privacy */}
        <section id="lp-privacy" className="lp-section lp-section--soft">
          <SectionHead
            kicker="الخصوصية"
            title="بيانات الخدمة في إيد أمينة"
            text="صور أطفال وبيانات حساسة. دي الإجراءات المطبقة فعلًا في نور."
          />
          <div className="lp-privacy">
            {PRIVACY.map((item) => (
              <article className="lp-privacy__card" key={item.title}>
                <span className="lp-feature__icon">
                  <Icon name={item.icon} size={20} />
                </span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ----------------------------------------------------------- plans */}
        <section id="lp-plans" className="lp-section lp-section--dark lp-section--nour">
          <img
            className="lp-nour-float lp-nour-float--point"
            src={nourPoint}
            alt=""
            aria-hidden="true"
            width="154"
            height="324"
            loading="lazy"
          />
          <SectionHead
            kicker="الباقات"
            title="اشتراك واضح، من غير مفاجآت"
            text="كل باقة فيها مميزات واضحة وحد أقصى للأشخاص. تقدر تجدد شهري أو سنوي."
          />

          {!loaded && (
            <p className="lp-plans__state" role="status">جارٍ تحميل الباقات...</p>
          )}

          {loaded && (plansError || noPlans) && (
            <div className="lp-plans__state">
              <p>مش قادرين نعرض الأسعار دلوقتي.</p>
              <a
                className="lp-btn lp-btn--gold lp-btn--lg"
                href={waLink('مرحبا، عايز أعرف أسعار باقات نور')}
              >
                <Icon name="whatsapp" size={18} /> كلّمنا لمعرفة الأسعار
              </a>
            </div>
          )}

          {loaded && !plansError && !noPlans && (
            <>
              {availablePeriods.length > 1 && (
                <div className="lp-toggle" role="group" aria-label="مدة الاشتراك">
                  {availablePeriods.map((value) => (
                    <button
                      type="button"
                      key={value}
                      className={period === value ? 'is-on' : ''}
                      aria-pressed={period === value}
                      onClick={() => setPeriod(value)}
                    >
                      {PERIOD_LABELS[value] || value}
                    </button>
                  ))}
                </div>
              )}
              {shownPlans.length === 0 ? (
                <p className="lp-plans__state">مفيش باقات متاحة للمدة دي. جرّب المدة التانية أو كلّمنا.</p>
              ) : (
                <div className="lp-plans">
                  {shownPlans.map((plan) => {
                    const names = planFeatures(plan)
                    return (
                      <article className="lp-plan" key={plan.id}>
                        <h3>{plan.name}</h3>
                        <div className="lp-plan__price">
                          {plan.price}{' '}
                          <small>
                            جنيه / {PERIOD_LABELS[plan.billing_period] || 'دفعة'}
                          </small>
                        </div>
                        <ul>
                          <li>
                            <Icon name="check" size={14} /> حد أقصى{' '}
                            {plan.max_persons ? `${plan.max_persons} شخص` : 'بدون حد'}
                          </li>
                          {names.length > 0 ? (
                            names.map((name) => (
                              <li key={name}>
                                <Icon name="check" size={14} /> {name}
                              </li>
                            ))
                          ) : (
                            <li>
                              <Icon name="check" size={14} /> المميزات حسب الاتفاق
                            </li>
                          )}
                          <li><Icon name="check" size={14} /> دعم ومتابعة على واتساب</li>
                          <li><Icon name="check" size={14} /> تحديثات مستمرة</li>
                        </ul>
                        <a
                          className="lp-btn lp-btn--lg"
                          href={waLink(`مرحبا، مهتم بباقة ${plan.name} (${PERIOD_LABELS[plan.billing_period] || ''})`)}
                        >
                          اطلب الباقة
                        </a>
                      </article>
                    )
                  })}
                </div>
              )}
              <p className="lp-plans__note">
                محتاج باقة مخصوصة لكنيستك؟{' '}
                <a href={waLink('مرحبا، محتاج باقة مخصوصة لكنيستنا')}>كلّمنا</a> ونظبطها.
              </p>
            </>
          )}
        </section>

        {/* ------------------------------------------------------------- faq */}
        <section id="lp-faq" className="lp-section lp-section--nour">
          <img
            className="lp-nour-float lp-nour-float--late"
            src={nourWave}
            alt=""
            aria-hidden="true"
            width="182"
            height="333"
            loading="lazy"
          />
          <SectionHead
            kicker="أسئلة شائعة"
            title="أسئلة بتتكرر من الخدام"
            text="لو إجابتك مش هنا، ابعتلنا على واتساب."
          />
          <div className="lp-faq">
            {FAQ.map((item) => (
              <details className="lp-faq__item" key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* --------------------------------------------------------- contact */}
        <section id="lp-contact" className="lp-section lp-section--soft">
          <div className="lp-contact lp-reveal">
            <div className="lp-contact__intro">
              <span className="lp-kicker">تواصل</span>
              <h2>خلّينا نشغّل خدمتك</h2>
              <p>
                فيه شخص من التيم هيتواصل معاك بسرعة ويجاوبك على كل التفاصيل،
                وتقدر تطلب ميتنج مجانًا نناقش فيه كل احتياجاتك.
              </p>
              <div className="lp-contact__mascot">
                <img src={nourWave} alt="نور بيسلم عليك" width="182" height="333" loading="lazy" />
                <p><b>نور:</b> «كلّمنا وهجهّزلك تجربة على خدمتك.»</p>
              </div>
              <div className="lp-contact__person">
                <span className="lp-contact__avatar">KA</span>
                <div>
                  <b>KYROLLOS ASHRAF FAKHRY</b>
                  <small>Backend | AI LLM Engineer</small>
                  <small>Cairo, Egypt</small>
                </div>
              </div>
            </div>
            <div className="lp-contact__links">
              {CONTACTS.map((item) => (
                <a
                  className={`lp-contact__link${item.primary ? ' is-primary' : ''}`}
                  key={item.label}
                  href={item.href}
                  target={item.external ? '_blank' : undefined}
                  rel={item.external ? 'noreferrer' : undefined}
                >
                  <span className="lp-contact__icon">
                    <Icon name={item.icon} size={22} />
                  </span>
                  <span className="lp-contact__text">
                    <small>{item.label}</small>
                    <b dir="ltr">{item.value}</b>
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <span>© {new Date().getFullYear()} نور — كل الحقوق محفوظة.</span>
        <div className="lp-footer__links">
          <a href={PORTFOLIO} target="_blank" rel="noreferrer">Portfolio</a>
          <a href={LINKEDIN} target="_blank" rel="noreferrer">LinkedIn</a>
          <a href={GITHUB} target="_blank" rel="noreferrer">GitHub</a>
          <Link to="/login">دخول النظام</Link>
        </div>
      </footer>

      {activeShot && (
        <div
          className="lp-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`صورة ${lightbox + 1} من ${ALL_SCREENS.length}: ${activeShot.caption}`}
        >
          <div className="lp-lightbox__bar">
            <span className="lp-lightbox__count" dir="ltr">
              {lightbox + 1} / {ALL_SCREENS.length}
            </span>
            <span className="lp-lightbox__kind">
              {lightbox < MOBILE_SCREENS.length ? 'موبايل' : 'كمبيوتر'}
            </span>
            <button
              type="button"
              className="lp-lightbox__close"
              onClick={closeLightbox}
              aria-label="إغلاق الصورة"
            >
              <Icon name="close" size={22} />
            </button>
          </div>
          <div
            className="lp-lightbox__stage"
            onClick={(event) => {
              if (event.target === event.currentTarget) closeLightbox()
            }}
            onTouchStart={(event) => {
              touchX.current = event.touches[0].clientX
            }}
            onTouchEnd={(event) => {
              if (touchX.current === null) return
              const delta = event.changedTouches[0].clientX - touchX.current
              touchX.current = null
              if (Math.abs(delta) > 45) stepLightbox(delta < 0 ? 1 : -1)
            }}
          >
            <button
              type="button"
              className="lp-lightbox__nav lp-lightbox__nav--prev"
              onClick={() => stepLightbox(-1)}
              aria-label="الصورة السابقة"
            >
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5l7 7-7 7" /></svg>
            </button>
            <figure className="lp-lightbox__figure" onClick={(event) => event.stopPropagation()}>
              <img
                key={activeShot.src}
                className={`lp-lightbox__img${lightbox < MOBILE_SCREENS.length ? ' is-phone' : ''}`}
                src={activeShot.src}
                alt={activeShot.alt}
                draggable="false"
              />
            </figure>
            <button
              type="button"
              className="lp-lightbox__nav lp-lightbox__nav--next"
              onClick={() => stepLightbox(1)}
              aria-label="الصورة التالية"
            >
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
          </div>
          <div className="lp-lightbox__foot">
            <p>{activeShot.caption}</p>
            <span>استخدم الأسهم ← → للتنقل · Esc للإغلاق</span>
          </div>
        </div>
      )}
    </div>
  )
}
