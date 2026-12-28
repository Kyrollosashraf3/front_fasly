import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { SaaPlanAPI } from '../../lib/endpoints'
import { Icon } from '../../components/ui/Icon'
import { DownloadApps } from '../../components/ui/DownloadApps'
import logo from '../../assets/logo.png'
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
  { icon: 'whatsapp', label: 'واتساب', href: WHATSAPP, primary: true },
  { icon: 'phone', label: 'تليفون', href: `tel:${PHONE}` },
  { icon: 'mail', label: 'الإيميل', href: `mailto:${EMAIL}` },
  { icon: 'user', label: 'LinkedIn', href: LINKEDIN },
  { icon: 'grid', label: 'GitHub', href: GITHUB },
  { icon: 'star', label: 'البورتفوليو', href: PORTFOLIO },
]

// صور قسم «شاشات وأزرار من جوّه النظام» بتتحمّل تلقائيًا من الفولدر ده.
// اسم الملف (من غير الامتداد) هو العنوان اللي يظهر تحت الصورة.
const SCREEN_FILES = import.meta.glob(
  '../../assets/landing-screens/*.{png,jpg,jpeg,webp,avif,gif,svg}',
  { eager: true, query: '?url', import: 'default' },
)
const SITE_SCREENS = Object.entries(SCREEN_FILES)
  .map(([path, url]) => {
    const file = path.split('/').pop() || ''
    const title = file.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()
    return { url, title }
  })
  .sort((a, b) => a.title.localeCompare(b.title, 'ar'))

const FEATURES = [
  { icon: 'boys', title: 'سجل الشعب', text: 'بيانات كاملة لكل ولد وخادم: رقم قومي، مهارات، اعتراف، وملاحظات المتابعة.' },
  { icon: 'camera', title: 'صور الأولاد', text: 'ارفع صور متعددة لكل ولد، وصورته تظهر في القوائم وملف الشخص.' },
  { icon: 'calendar', title: 'حضور يدوي وبصمة الوجه', text: 'حضور الجمعة والقداس يدوي أو ببصمة الوجه، مع حساب المواظبة والغياب المتكرر.' },
  { icon: 'church', title: 'حجز الاعترافات', text: 'الولد أو الخادم يحجز ميعاد اعتراف، وأبونا يتابع الطلبات والمواعيد.' },
  { icon: 'heart', title: 'افتقاد وخط زيارات', text: 'تسجيل الافتقاد الأسبوعي وخريطة طريق لأقرب البيوت للزيارة.' },
  { icon: 'gift', title: 'الطايو', text: 'محافظ للأولاد والفرق، وحد سنوي للفصل، ومكافآت المسابقات والتسميع.' },
  { icon: 'clipboard', title: 'تقييم الخادم', text: 'حضور الخادم، الافتقاد، التحضير، والالتزام الأسبوعي في تقرير واحد.' },
  { icon: 'chart', title: 'تحليلات الأداء', text: 'لوحات للأولاد والخدام والافتقاد، بأرقام واضحة لكل أسبوع.' },
  { icon: 'trophy', title: 'مسابقات وتسميع', text: 'تسجيل التسميع والطايو المستحق لكل ولد ولكل فريق.' },
  { icon: 'note', title: 'فقرات وخطط', text: 'مكتبة فقرات وتوزيعها على الفصول مع خطة كل مرحلة.' },
  { icon: 'grid', title: 'وسائل إيضاح', text: 'مخزن كامل للوسائل: أرصدة، طلبات، تسليمات، واسترجاعات.' },
  { icon: 'bell', title: 'إشعارات فورية', text: 'رسالة على موبايل الخدام أول ما يفتح الافتقاد أو الغياب.' },
  { icon: 'shield', title: 'صلاحيات دقيقة', text: 'كل دور بيشوف شغله بس: خادم، أمين فصل، أمين مرحلة، أبونا.' },
]

const STEPS = [
  { n: '01', title: 'فعّل حساب الكنيسة', text: 'أدمن المنصة بيفعّل باقة للكنيسة، وكل الناس بتسجّل برقم تليفونها.' },
  { n: '02', title: 'أضف الشعب والخدام', text: 'استيراد من إكسل أو إضافة فردية، وتقسيم الأولاد على الخدام في دقايق.' },
  { n: '03', title: 'اشتغل من الموبايل', text: 'حضور، افتقاد، رحلات ومسابقات — كل ده من نفس الشاشة، أونلاين.' },
]

const PLANS_FALLBACK = [
  { id: 'm1', name: 'البداية', billing_period: 'monthly', price: 499, max_persons: 150 },
  { id: 'm2', name: 'الكنيسة', billing_period: 'monthly', price: 899, max_persons: 600 },
  { id: 'y1', name: 'البداية', billing_period: 'yearly', price: 4990, max_persons: 150 },
  { id: 'y2', name: 'الكنيسة', billing_period: 'yearly', price: 8990, max_persons: 600 },
]

const PERIOD_LABELS = { monthly: 'شهري', yearly: 'سنوي' }

/** Reveal-on-scroll: adds `is-in` once a section enters the viewport. */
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
    const observeAll = () =>
      node.querySelectorAll('.lp-reveal:not(.is-in)').forEach((el) => observer.observe(el))
    observeAll()
    // Plan cards are built after the API answers, so they are new nodes:
    // without this watch they keep opacity 0 and the plans section looks empty.
    const watcher = new MutationObserver(observeAll)
    watcher.observe(node, { childList: true, subtree: true })
    return () => {
      watcher.disconnect()
      observer.disconnect()
    }
  }, [])
  return ref
}

function SectionHead({ kicker, title, text }) {
  return (
    <div className="lp-head lp-reveal">
      <span className="lp-kicker">{kicker}</span>
      <h2 className="lp-title">{title}</h2>
      {text && <p className="lp-sub">{text}</p>}
    </div>
  )
}

/** A small, honest mock of the real screens — built with the app's own tokens. */
function ScreenMock({ kind }) {
  if (kind === 'dashboard') {
    return (
      <div className="lp-mock lp-mock--dash">
        <div className="lp-mock__bar">
          <span className="lp-mock__dot" />
          <span className="lp-mock__dot" />
          <span className="lp-mock__dot" />
          <span className="lp-mock__tab">أداء الأولاد</span>
        </div>
        <div className="lp-mock__kpis">
          <div className="lp-mock__kpi lp-mock__kpi--dark">
            <small>حضور الأسبوع</small>
            <b>٨٧%</b>
          </div>
          <div className="lp-mock__kpi">
            <small>غياب متكرر</small>
            <b>١٢</b>
          </div>
          <div className="lp-mock__kpi">
            <small>افتقاد</small>
            <b>٩٤%</b>
          </div>
        </div>
        <div className="lp-mock__chart">
          {[46, 72, 58, 88, 64, 92, 76].map((height, index) => (
            <span key={index} style={{ height: `${height}%` }} />
          ))}
        </div>
        <div className="lp-mock__rows">
          <div className="lp-mock__row"><span>بيشوي مجدي</span><em className="lp-pill lp-pill--ok">مواظب</em></div>
          <div className="lp-mock__row"><span>مينا رأفت</span><em className="lp-pill">غياب</em></div>
          <div className="lp-mock__row"><span>كيرلس سامح</span><em className="lp-pill lp-pill--ok">مواظب</em></div>
        </div>
      </div>
    )
  }
  if (kind === 'sheet') {
    return (
      <div className="lp-mock">
        <div className="lp-mock__bar">
          <span className="lp-mock__dot" />
          <span className="lp-mock__dot" />
          <span className="lp-mock__dot" />
          <span className="lp-mock__tab">حضور الجمعة</span>
        </div>
        <div className="lp-mock__sheet">
          {['بيشوي مجدي', 'مينا رأفت', 'كيرلس سامح', 'يوسف عماد'].map((name, index) => (
            <div className="lp-mock__sheet-row" key={name}>
              <span>{name}</span>
              <b className={index === 1 ? 'off' : 'on'}>{index === 1 ? '✕' : '✓'}</b>
            </div>
          ))}
        </div>
        <div className="lp-mock__save">حفظ الحضور</div>
      </div>
    )
  }
  return (
    <div className="lp-mock lp-mock--buttons">
      <div className="lp-mock__bar">
        <span className="lp-mock__dot" />
        <span className="lp-mock__dot" />
        <span className="lp-mock__dot" />
        <span className="lp-mock__tab">أزرار الشاشة</span>
      </div>
      <div className="lp-mock__btns">
        <span className="lp-btn lp-btn--navy">إضافة ولد</span>
        <span className="lp-btn lp-btn--gold">تسجيل اعتراف</span>
        <span className="lp-btn">حفظ الحضور</span>
        <span className="lp-btn">خريطة الافتقاد</span>
        <span className="lp-btn lp-btn--soft">إرسال إشعار</span>
        <span className="lp-btn">تصدير إكسل</span>
      </div>
    </div>
  )
}

export default function LandingPage() {
  const reveal = useReveal()
  const [plans, setPlans] = useState([])
  const [period, setPeriod] = useState('monthly')

  useEffect(() => {
    document.title = 'فصلي — نظام إدارة مدارس الأحد'
    // The public packages come from the same table the admin fills in.
    SaaPlanAPI.publicList()
      .then((rows) => setPlans(Array.isArray(rows) ? rows : []))
      .catch(() => setPlans([]))
  }, [])

  const shownPlans = plans.length ? plans : PLANS_FALLBACK
  const filtered = shownPlans.filter((plan) => plan.billing_period === period)
  const list = filtered.length ? filtered : shownPlans

  return (
    <div className="lp" ref={reveal}>
      <header className="lp-nav">
        <button
          type="button"
          className="lp-brand"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <img className="lp-brand__mark" src={logo} alt="فصلي" />
          <span className="lp-brand__text">
            <b>فصلي</b>
            <small>إدارة مدارس الأحد</small>
          </span>
        </button>
        {/* Buttons, not #anchors: the app runs on HashRouter, where an anchor
            would be read as a route change. */}
        <nav className="lp-nav__links">
          {[
            ['lp-features', 'المميزات'],
            ['lp-screens', 'شوف التطبيق'],
            ['lp-plans', 'الباقات'],
            ['lp-contact', 'تواصل'],
          ].map(([id, label]) => (
            <button
              type="button"
              key={id}
              onClick={() =>
                document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="lp-nav__actions">
          <Link to="/login" className="lp-btn">دخول</Link>
          <a className="lp-btn lp-btn--gold" href={waLink('مرحبا، عايز أعرف أكتر عن فصلي')}>
            <Icon name="whatsapp" size={16} /> كلّمنا واتساب
          </a>
        </div>
      </header>

      <main id="lp-top">
        {/* ------------------------------------------------ download strip */}
        <section className="lp-downloads lp-reveal" aria-label="تحميل التطبيق">
          <span className="lp-downloads__kicker">
            <Icon name="download" size={14} /> حمّل تطبيق فصلي
          </span>
          <p className="lp-downloads__text">
            نفس حسابك على الموبايل والكمبيوتر. نزّل النسخة المناسبة لجهازك.
          </p>
          <DownloadApps variant="hero" />
        </section>

        {/* ------------------------------------------------------------ hero */}
        <section className="lp-hero">
          <div className="lp-hero__glow" aria-hidden="true" />
          <div className="lp-hero__text lp-reveal">
            <span className="lp-badge">
              <Icon name="sparkles" size={14} /> نظام واحد لكل خدمة الأحد
            </span>
            <h1>
              كل شغل مدارس الأحد
              <span> في مكان واحد</span>
            </h1>
            <p>
              الشعب، الحضور، الافتقاد، الفقرات، الرحلات والمسابقات — نظام واحد
              بيلغي الورق والشيتات، ويدّي كل خادم شغله من موبايله في ثواني.
            </p>
            <div className="lp-audience">
              <span className="lp-audience__title">تطبيق لكل الشعب</span>
              <div className="lp-audience__roles">
                {[
                  'الولد',
                  'الخادم',
                  'أمين الفصل',
                  'أمين المرحلة',
                  'السكرتارية',
                  'وسائل الإيضاح',
                  'أبونا',
                ].map((role) => (
                  <span className="lp-audience__pill" key={role}>
                    {role}
                  </span>
                ))}
              </div>
              <ul className="lp-audience__list">
                <li>مناسب لإدارة كل الخدمات من ابتدائي لجامعيين لاجتماع الخدام والشعب.</li>
                <li>كل أمين بيشوف فصله.</li>
                <li>كل أمين مرحلة بيشوف خدامه.</li>
                <li>وأبونا شايف كل الخدمات.</li>
              </ul>
            </div>
            <div className="lp-hero__cta">
              <a className="lp-btn lp-btn--gold lp-btn--lg" href={waLink('مرحبا، عايز أعرف أكتر عن فصلي')}>
                <Icon name="whatsapp" size={18} /> ابدأ من واتساب
              </a>
              <a className="lp-btn lp-btn--ghost lp-btn--lg" href={PORTFOLIO} target="_blank" rel="noreferrer">
                بورتفوليو المطوّر <Icon name="chevronEnd" size={14} />
              </a>
            </div>
          </div>
          <div className="lp-hero__visual lp-reveal">
            <div className="lp-phone">
              <div className="lp-phone__notch" />
              <div className="lp-phone__screen">
                <div className="lp-phone__head">
                  <img className="lp-phone__logo" src={logo} alt="فصلي" />
                  <div>
                    <b>أهلاً يا مينا</b>
                    <small>أمين فصل — أولى إعدادي</small>
                  </div>
                  <span className="lp-phone__bell" aria-label="عندك إشعار جديد">
                    <Icon name="bell" size={16} />
                    <i />
                  </span>
                </div>
                <div className="lp-phone__notif">
                  <span className="lp-phone__notif-icon">
                    <Icon name="bell" size={14} />
                  </span>
                  <span>ابونا بيفكرك بكرا ميعاد اعترافك الساعة 5</span>
                </div>
                <div className="lp-phone__tiles">
                  {[
                    ['camera', 'حضور بالبصمة'],
                    ['gift', 'ابعت طايو'],
                    ['heart', 'سجل افتقاد'],
                    ['pin', 'لوكيشن ولد'],
                    ['chart', 'أداء خدامي'],
                    ['navigate', 'اشتراك رحلة'],
                    ['trophy', 'مسابقة جديدة'],
                    ['grid', 'اطلب وسيلة إيضاح'],
                    ['calendar', 'مواظبة'],
                    ['phone', 'محتاج افتقاد'],
                    ['star', 'أعياد ميلاد'],
                    ['clipboard', 'توزيع فقرات'],
                  ].map(([icon, label]) => (
                    <div className="lp-tile" key={label}>
                      <Icon name={icon} size={17} />
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="lp-hero__chip lp-hero__chip--a">
              <Icon name="check" size={14} /> تم حفظ الحضور
            </div>
            <div className="lp-hero__chip lp-hero__chip--b">
              <Icon name="bell" size={14} /> إشعار للخدام
            </div>
          </div>
        </section>

        {/* -------------------------------------------------------- features */}
        <section id="lp-features" className="lp-section">
          <SectionHead
            kicker="المميزات"
            title="كل اللي الخدمة محتاجاه، معمول ليه"
            text="مش تطبيق عام اتظبط على الكنيسة. كل شاشة اتبنت من شغل الخدام الحقيقي."
          />
          <div className="lp-features">
            {FEATURES.map((feature) => (
              <article className="lp-feature lp-reveal" key={feature.title}>
                <span className="lp-feature__icon"><Icon name={feature.icon} size={20} /></span>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* --------------------------------------------------------- screens */}
        <section id="lp-screens" className="lp-section lp-section--soft">
          <SectionHead
            kicker="شوف التطبيق"
            title="شاشات وأزرار من جوّه النظام"
            text="نماذج من شاشات وأزرار النظام — العنوان اللي تحت كل صورة هو اسم ملفها."
          />
          {SITE_SCREENS.length === 0 ? (
            <p className="lp-screens-empty">
              لسه مفيش صور للشاشات. حط الصور في فولدر
              src/assets/landing-screens وستظهر هنا تلقائيًا.
            </p>
          ) : (
            <div className="lp-screens">
              {SITE_SCREENS.map((screen) => (
                <figure className="lp-screen lp-reveal" key={screen.url}>
                  <img src={screen.url} alt={screen.title} loading="lazy" />
                  <figcaption>{screen.title}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>

        {/* ----------------------------------------------------------- steps */}
        <section className="lp-section">
          <SectionHead
            kicker="بيشتغل إزاي"
            title="من التسجيل لأول شيت في نفس اليوم"
            text="مفيش تدريب طويل. الأزرار بتقول اللي بتعمله."
          />
          <div className="lp-steps">
            {STEPS.map((step) => (
              <article className="lp-step lp-reveal" key={step.n}>
                <span className="lp-step__n">{step.n}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ----------------------------------------------------------- plans */}
        <section id="lp-plans" className="lp-section lp-section--dark">
          <SectionHead
            kicker="الباقات"
            title="اشتراك واضح، من غير مفاجآت"
            text="كل باقة ليها فيتشرز وحد أقصى للأشخاص. تقدر تجدد شهري أو سنوي."
          />
          <div className="lp-toggle">
            <button
              type="button"
              className={period === 'monthly' ? 'is-on' : ''}
              onClick={() => setPeriod('monthly')}
            >
              شهري
            </button>
            <button
              type="button"
              className={period === 'yearly' ? 'is-on' : ''}
              onClick={() => setPeriod('yearly')}
            >
              سنوي
            </button>
          </div>
          <div className="lp-plans">
            {list.map((plan, index) => (
              <article
                className={`lp-plan lp-reveal${index === 1 ? ' lp-plan--featured' : ''}`}
                key={plan.id}
              >
                {index === 1 && <span className="lp-plan__flag">الأكثر اختيارًا</span>}
                <h3>{plan.name}</h3>
                <div className="lp-plan__price">
                  {plan.price} <small>جنيه / {PERIOD_LABELS[plan.billing_period] || 'شهر'}</small>
                </div>
                <ul>
                  <li>
                    <Icon name="check" size={14} /> حد أقصى{' '}
                    {plan.max_persons ? `${plan.max_persons} شخص` : 'بدون حد'}
                  </li>
                  <li>
                    <Icon name="check" size={14} />{' '}
                    {plan.features?.length
                      ? `${plan.features.length} فيتشر مفعّل`
                      : 'الفيتشرز حسب الاتفاق'}
                  </li>
                  <li><Icon name="check" size={14} /> دعم ومتابعة على واتساب</li>
                  <li><Icon name="check" size={14} /> تحديثات مستمرة</li>
                </ul>
                <a
                  className={`lp-btn lp-btn--lg${index === 1 ? ' lp-btn--gold' : ''}`}
                  href={waLink(`مرحبا، مهتم بباقة ${plan.name} (${PERIOD_LABELS[plan.billing_period] || ''})`)}
                >
                  اطلب الباقة
                </a>
              </article>
            ))}
          </div>
          <p className="lp-plans__note">
            محتاج باقة مخصوصة لكنيستك؟ <a href={waLink('مرحبا، محتاج باقة مخصوصة لكنيستنا')}>كلّمنا</a> ونظبطها.
          </p>
        </section>

        {/* --------------------------------------------------------- contact */}
        <section id="lp-contact" className="lp-section">
          <div className="lp-contact lp-reveal">
            <div className="lp-contact__intro">
              <span className="lp-kicker">تواصل</span>
              <h2>خلّينا نشغّل خدمتك</h2>
              <p>
                فيه شخص من التيم هيتواصل معاك بسرعة ويجاوبك على كل التفاصيل،
                وتقدر تطلب ميتنج مجانًا نناقش فيه كل احتياجاتك.
              </p>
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
                  target={item.href.startsWith('http') ? '_blank' : undefined}
                  rel="noreferrer"
                  aria-label={item.label}
                  title={item.label}
                >
                  <span className="lp-contact__icon">
                    <Icon name={item.icon} size={22} />
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <span>© {new Date().getFullYear()} فصلي — كل الحقوق محفوظة.</span>
        <div className="lp-footer__links">
          <a href={PORTFOLIO} target="_blank" rel="noreferrer">Portfolio</a>
          <a href={LINKEDIN} target="_blank" rel="noreferrer">LinkedIn</a>
          <a href={GITHUB} target="_blank" rel="noreferrer">GitHub</a>
          <Link to="/login">دخول النظام</Link>
        </div>
      </footer>
    </div>
  )
}
