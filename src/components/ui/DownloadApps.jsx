import { Icon } from './Icon'
import { Modal } from './Modal'

/**
 * DownloadApps — the app download buttons for Android (APK), iPhone (iOS)
 * and Windows desktop, each with a download icon and a share icon next to it.
 *
 * The files live in `public/downloads/` next to the site build, so the links
 * follow the deploy base path (BASE_URL).
 *
 *   variant="row"  → three app cards in one row, used inside the dialog
 *   variant="hero" → the row alone, used at the top of /site
 *
 * The share icon opens the phone share sheet (WhatsApp, Telegram, …); on a
 * desktop browser that has no share sheet it opens WhatsApp Web with the link.
 */
const BASE = import.meta.env.BASE_URL || '/'

const APPS = [
  {
    key: 'android',
    icon: 'android',
    title: 'أندرويد',
    sub: 'ملف APK',
    href: `${BASE}downloads/Fasly-1.0-release.apk`,
    fileName: 'Fasly-1.0-release.apk',
    ready: true,
  },
  {
    key: 'ios',
    icon: 'apple',
    title: 'آيفون',
    sub: 'iOS',
    href: null,
    ready: false,
  },
  {
    key: 'windows',
    icon: 'windows',
    title: 'ويندوز',
    sub: 'نسخة الكمبيوتر',
    href: `${BASE}downloads/Fasly-1.0-Setup.exe`,
    fileName: 'Fasly-1.0-Setup.exe',
    ready: true,
  },
]

function fullLink(href) {
  try {
    return new URL(href, window.location.origin).href
  } catch {
    return href
  }
}

/** Start the file download from the icon button. */
function downloadFile(app) {
  const a = document.createElement('a')
  a.href = app.href
  a.download = app.fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
}

/** Share the download link — WhatsApp is the usual destination. */
async function shareApp(app) {
  const url = fullLink(app.href)
  const title = `تطبيق فصلي — ${app.title}`
  if (navigator.share) {
    try {
      await navigator.share({ title, text: `حمّل تطبيق فصلي لـ ${app.title}`, url })
      return
    } catch (error) {
      if (error?.name === 'AbortError') return
    }
  }
  const text = `${title}\n${url}`
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
}

export function DownloadApps({ variant = 'row', className = '', title = true }) {
  const head = title && variant !== 'hero'
  return (
    <div className={`dl dl--${variant}${className ? ` ${className}` : ''}`}>
      {head && (
        <div className="dl__head">
          <span className="dl__title">
            <Icon name="download" size={14} /> حمّل التطبيق
          </span>
          <span className="dl__hint">نفس حسابك على كل الأجهزة</span>
        </div>
      )}
      <div className="dl__row">
        {APPS.map((app) => (
          <div key={app.key} className={`dl__item dl__item--${app.key}`}>
            {app.ready ? (
              <a
                className={`dl__btn dl__btn--${app.key}`}
                href={app.href}
                download={app.fileName}
                aria-label={`تحميل تطبيق فصلي لـ ${app.title}`}
              >
                <span className="dl__icon">
                  <Icon name={app.icon} size={20} />
                </span>
                <span className="dl__text">
                  <b>{app.title}</b>
                  <small>{app.sub}</small>
                </span>
              </a>
            ) : (
              <div
                className={`dl__btn dl__btn--${app.key} is-soon`}
                title="نسخة الآيفون قريباً"
                aria-disabled="true"
              >
                <span className="dl__icon">
                  <Icon name={app.icon} size={20} />
                </span>
                <span className="dl__text">
                  <b>{app.title}</b>
                  <small>قريباً</small>
                </span>
              </div>
            )}

            {app.ready && (
              <div className="dl__acts">
                <button
                  type="button"
                  className="dl__act dl__act--download"
                  onClick={() => downloadFile(app)}
                  title="تحميل الملف"
                  aria-label={`تحميل ملف ${app.title}`}
                >
                  <Icon name="download" size={15} />
                </button>
                <button
                  type="button"
                  className="dl__act dl__act--share"
                  onClick={() => shareApp(app)}
                  title="مشاركة على واتساب"
                  aria-label={`مشاركة رابط ${app.title} على واتساب`}
                >
                  <Icon name="share" size={15} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/** The dialog behind the single «تحميل التطبيق» button. */
export function DownloadAppsDialog({ open, onClose }) {
  return (
    <Modal
      open={open}
      title="تحميل التطبيق"
      sub="اختر جهازك، أو ابعت النسخة لحد على واتساب"
      onClose={onClose}
    >
      <DownloadApps variant="row" title={false} />
    </Modal>
  )
}
