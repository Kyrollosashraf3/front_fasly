import { Icon } from './Icon'

/**
 * DownloadApps — the same three app download buttons everywhere:
 * Android (APK), iPhone (iOS) and Windows desktop.
 *
 * The files live in `public/downloads/` next to the site build, so the links
 * follow the deploy base path (BASE_URL).
 *
 *   variant="row"     → three buttons in one row, with a small title above
 *   variant="sheet"   → same row inside the account bottom sheet
 *   variant="compact" → three small tiles for the dark sidebar footer
 *   variant="hero"    → the row alone, used at the top of /site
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

export function DownloadApps({ variant = 'row', className = '', title = true }) {
  const head = title && variant !== 'compact' && variant !== 'hero'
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
        {APPS.map((app) =>
          app.ready ? (
            <a
              key={app.key}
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
              <span className="dl__arrow" aria-hidden="true">
                <Icon name="download" size={15} />
              </span>
            </a>
          ) : (
            <div
              key={app.key}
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
          ),
        )}
      </div>
    </div>
  )
}
