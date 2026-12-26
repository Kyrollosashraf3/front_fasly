import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { Icon } from '../../components/ui/Icon'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { AttendAPI, FaceAPI } from '../../lib/endpoints'
import { formatDate } from '../../lib/format'

/** Camera preview + capture button; stops the tracks as soon as it unmounts. */
function CameraBox({ active, onFile, busy, label }) {
  const videoRef = useRef(null)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  // الخلفية هي الأساس: الخادم هو اللي بيصوّر الولاد وهو واقف قصادهم.
  const [facing, setFacing] = useState('environment')
  const isFront = facing === 'user'

  useEffect(() => {
    if (!active) return undefined
    let stream = null
    let cancelled = false
    setError('')
    setReady(false)
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('الكاميرا غير متاحة على هذا الجهاز أو المتصفح.')
      return undefined
    }
    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        if (videoRef.current) {
          videoRef.current.srcObject = s
          videoRef.current.play?.().catch(() => {})
        }
        setReady(true)
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.name === 'NotAllowedError') setError('لازم تسمح للمتصفح باستخدام الكاميرا.')
        else setError('مش قادر أفتح الكاميرا.')
      })
    return () => {
      cancelled = true
      if (stream) stream.getTracks().forEach((t) => t.stop())
      if (videoRef.current) videoRef.current.srcObject = null
    }
  }, [active, facing])

  const capture = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (!blob) return
        onFile(new File([blob], 'face.jpg', { type: 'image/jpeg' }))
      },
      'image/jpeg',
      0.92,
    )
  }

  return (
    <div className="face-camera">
      <div className="face-camera__frame">
        <video
          ref={videoRef}
          className={`face-camera__video${isFront ? ' is-mirrored' : ''}`}
          playsInline
          muted
          autoPlay
        />
        {!ready && !error && <div className="face-camera__hint">جاري فتح الكاميرا...</div>}
        {error && <div className="face-camera__hint is-error">{error}</div>}
      </div>
      {label && (
        <div className="face-camera__label">
          {label} · الكاميرا {isFront ? 'الأمامية' : 'الخلفية'}
        </div>
      )}
      <div className="face-camera__actions">
        <Button
          variant="accent"
          disabled={!ready || busy || Boolean(error)}
          loading={busy}
          onClick={capture}
          icon={<Icon name="check" size={16} />}
        >
          {busy ? 'جاري التحقق...' : 'التقاط الصورة'}
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => setFacing((current) => (current === 'environment' ? 'user' : 'environment'))}
          icon={<Icon name="refresh" size={16} />}
        >
          {isFront ? 'تدوير الكاميرا للخلفية' : 'تدوير الكاميرا للأمامية'}
        </Button>
      </div>
    </div>
  )
}

/**
 * FaceSheetModal — يسجل حضور الأولاد بصمة الوجه، أو يسجل / يمسح وجه أي ولد
 * في الفصل. الحضور بيتعلّم في نفس الـ sheet المحلي، والمستخدم يحفظ بزر الحفظ.
 */
export function FaceSheetModal({ open, onClose, classId, sheet }) {
  const toast = useToast()
  const [tab, setTab] = useState('attendance')
  const [status, setStatus] = useState([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [captureFor, setCaptureFor] = useState(null)
  const [lastResult, setLastResult] = useState(null)
  // نسبة الحضور من أول السنة لكل ولد (من سجل الحضور الكامل للفصل).
  const [stats, setStats] = useState({ totalDays: 0, present: {} })
  // الوجه المتطابق المنتظر تأكيد «OK» قبل تسجيل الحضور.
  const [pending, setPending] = useState(null)

  const loadStatus = useCallback(async () => {
    if (!classId) return
    setLoading(true)
    setLoadError('')
    try {
      setStatus(await FaceAPI.status(classId))
    } catch (err) {
      setLoadError(err.message)
    } finally {
      setLoading(false)
    }
  }, [classId])

  const loadStats = useCallback(async () => {
    if (!classId) return
    try {
      const rows = await AttendAPI.list({ class_id: classId })
      const days = new Set()
      const present = {}
      for (const row of rows || []) {
        if (row.date) days.add(String(row.date).slice(0, 10))
        if (row.present) present[row.assignmentId] = (present[row.assignmentId] || 0) + 1
      }
      setStats({ totalDays: days.size, present })
    } catch {
      setStats({ totalDays: 0, present: {} })
    }
  }, [classId])

  const percentFor = (assignmentId) => {
    if (!stats.totalDays) return null
    const count = stats.present[assignmentId] || 0
    return Math.round((count * 100) / stats.totalDays)
  }

  useEffect(() => {
    if (!open) {
      setCaptureFor(null)
      setPending(null)
      setBusy(false)
      return
    }
    setTab('attendance')
    setLastResult(null)
    setPending(null)
    setCaptureFor(null)
    loadStatus()
    loadStats()
  }, [open, loadStatus, loadStats])

  if (!open) return null

  const registeredCount = status.filter((row) => row.hasFace).length
  const boys = sheet.data?.boys || []

  const handleAttendanceFile = async (file) => {
    setBusy(true)
    setLastResult(null)
    try {
      const res = await FaceAPI.match(classId, file)
      if (res.matched && res.assignmentId) {
        const absentLast = sheet.previousAbsent?.has(res.assignmentId)
        setPending({
          assignmentId: res.assignmentId,
          fullName: res.fullName,
          score: res.score,
          absentLast,
          percent: percentFor(res.assignmentId),
        })
      } else {
        setLastResult({
          ok: false,
          text: `الوجه مش متطابق مع أي ولد مسجل في الفصل (أعلى تشابه ${res.score != null ? res.score.toFixed(2) : '—'}).`,
        })
        toast.error('الوجه مش متطابق مع أي ولد مسجل.')
      }
    } catch (err) {
      setLastResult({ ok: false, text: err.message })
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  const confirmPending = (withLiturgy) => {
    if (!pending) return
    const liturgy = Boolean(withLiturgy)
    sheet.setMark(pending.assignmentId, { present: true, liturgy })
    setLastResult({
      ok: true,
      name: pending.fullName,
      score: pending.score,
      text: liturgy
        ? `تم تعليم ${pending.fullName} حاضر وحضر القداس. متنساش تحفظ الحضور.`
        : `تم تعليم ${pending.fullName} حاضر بدون قداس. متنساش تحفظ الحضور.`,
    })
    toast.success(
      liturgy
        ? `حضور ${pending.fullName} + القداس`
        : `حضور ${pending.fullName} بدون قداس`,
    )
    setPending(null)
  }

  const handleRegisterFromPhotos = async () => {
    setBusy(true)
    try {
      const res = await FaceAPI.registerFromPhotos(classId)
      setStatus(res.rows || [])
      const parts = [`تم تسجيل ${res.registered} وجه`]
      if (res.noPhoto) parts.push(`${res.noPhoto} بدون صور`)
      if (res.failed) parts.push(`${res.failed} فشل استخراج الوجه`)
      toast.success(parts.join(' · '))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleRegisterFromLatest = async (row) => {
    setBusy(true)
    try {
      await FaceAPI.registerFromLatestPhoto(row.personId)
      toast.success(
        row.hasFace
          ? `تم تحديث بصمة وجه ${row.fullName} من آخر صورة.`
          : `تم تسجيل بصمة وجه ${row.fullName} من آخر صورة.`,
      )
      await loadStatus()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleRegisterFile = async (personId, file) => {
    setBusy(true)
    try {
      const row = await FaceAPI.register(personId, file)
      toast.success(`تم تسجيل وجه ${row.fullName || ''}`.trim())
      setCaptureFor(null)
      await loadStatus()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  const removeFace = async (row) => {
    setBusy(true)
    try {
      await FaceAPI.remove(row.personId)
      toast.success(`تم مسح وجه ${row.fullName}`)
      await loadStatus()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="بصمة الوجه"
      sub={classId ? `حضور ${formatDate(sheet.date)} · ${registeredCount} وجه مسجل` : ''}
      onClose={onClose}
      size="lg"
    >
      <div className="face-tabs">
        <button
          type="button"
          className={`face-tab${tab === 'attendance' ? ' is-active' : ''}`}
          onClick={() => {
            setTab('attendance')
            setCaptureFor(null)
          }}
        >
          تسجيل الحضور
        </button>
        <button
          type="button"
          className={`face-tab${tab === 'register' ? ' is-active' : ''}`}
          onClick={() => {
            setTab('register')
            setCaptureFor(null)
          }}
        >
          تسجيل وجوه الأولاد
        </button>
      </div>

      {tab === 'attendance' && (
        <div className="face-panel">
          <p className="face-note">
            وجّه الكاميرا ناحية الولد واضغط «التقاط الصورة». لو الوجه متطابق هتظهر علامة
            الصح وبوكس «حضور القداس»: اضغط «حضر القداس» لو حضر القداس، أو «كمل» لو حضره
            بدون قداس. بعدها التقط الولد اللي بعده.
          </p>
          <CameraBox
            active={open && tab === 'attendance'}
            busy={busy}
            onFile={handleAttendanceFile}
            label="كاميرا تسجيل الحضور"
          />
          {pending && (
            <div className="face-confirm">
              <div className="face-confirm__check">
                <Icon name="check" size={18} />
              </div>
              <div className="face-confirm__body">
                <div className="face-confirm__name">{pending.fullName}</div>
                <div className="face-confirm__meta">
                  <span>آخر جمعة: {pending.absentLast ? 'غايب' : 'حاضر'}</span>
                  <span>
                    نسبة الحضور من أول السنة:{' '}
                    {pending.percent != null ? `${pending.percent}%` : '—'}
                  </span>
                </div>
                <div className="face-confirm__question">حضر القداس؟</div>
              </div>
              <div className="face-confirm__actions">
                <Button variant="primary" size="sm" onClick={() => confirmPending(true)}>
                  حضر القداس
                </Button>
                <Button variant="secondary" size="sm" onClick={() => confirmPending(false)}>
                  كمل
                </Button>
              </div>
            </div>
          )}
          {lastResult && (
            <div className={`face-result${lastResult.ok ? ' is-ok' : ' is-bad'}`}>
              <Icon name={lastResult.ok ? 'check' : 'alert'} size={16} />
              <span>{lastResult.text}</span>
            </div>
          )}
          {registeredCount === 0 && !loading && !loadError && (
            <div className="face-result is-bad">
              <Icon name="alert" size={16} />
              <span>مفيش أي وجه مسجل في الفصل. سجّل الوجوه أول من تبويب «تسجيل وجوه الأولاد».</span>
            </div>
          )}
          {boys.length > 0 && (
            <div className="face-roster">
              {boys.map((boy) => {
                const present = Boolean(sheet.getMark(boy.assignmentId).present)
                const percent = percentFor(boy.assignmentId)
                return (
                  <div
                    key={boy.assignmentId}
                    className={`face-roster__row${present ? ' is-present' : ''}`}
                  >
                    <span className="face-roster__check">
                      {present ? <Icon name="check" size={14} /> : <span className="face-roster__dot" />}
                    </span>
                    <span className="face-roster__name">{boy.fullName}</span>
                    {sheet.previousAbsent?.has(boy.assignmentId) && (
                      <span className="face-roster__absent">غايب آخر جمعة</span>
                    )}
                    <span className="face-roster__pct">
                      {percent != null ? `${percent}%` : '—'}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'register' && (
        <div className="face-panel">
          {loadError && (
            <div className="face-result is-bad">
              <Icon name="alert" size={16} />
              <span>{loadError}</span>
            </div>
          )}
          {!captureFor && (
            <div className="face-register-batch">
              <Button
                variant="primary"
                disabled={busy || loading}
                loading={busy}
                icon={<Icon name="upload" size={15} />}
                onClick={handleRegisterFromPhotos}
              >
                تسجيل الوجوه من صور الأولاد
              </Button>
              <span className="face-note">
                بياخد آخر صورة مرفوعة لكل ولد ويستخرج بصمة الوجه ويحفظها. أو سجّل
                ولد واحد من زر «تسجيل من آخر صورة» في القائمة تحت.
              </span>
            </div>
          )}
          {captureFor && (
            <div className="face-register-box">
              <CameraBox
                active={Boolean(captureFor)}
                busy={busy}
                onFile={(file) => handleRegisterFile(captureFor.personId, file)}
                label={`صورة وجه: ${captureFor.fullName}`}
              />
              <Button variant="secondary" size="sm" onClick={() => setCaptureFor(null)}>
                إلغاء
              </Button>
            </div>
          )}
          {loading && <div className="face-note">جاري التحميل...</div>}
          <div className="face-list">
            {status.map((row) => (
              <div key={row.personId} className="face-row">
                <span className="face-row__name">{row.fullName}</span>
                <span className={`face-badge${row.hasFace ? ' is-on' : ''}`}>
                  {row.hasFace ? 'الوجه مسجل ✓' : 'لسه محتاج تسجيل'}
                </span>
                <div className="face-row__actions">
                  <Button
                    variant={row.hasFace ? 'secondary' : 'primary'}
                    size="sm"
                    disabled={busy}
                    onClick={() => handleRegisterFromLatest(row)}
                  >
                    {row.hasFace ? 'تحديث من آخر صورة' : 'تسجيل من آخر صورة'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => setCaptureFor(row)}
                  >
                    {row.hasFace ? 'تصوير جديد' : 'تصوير الوجه'}
                  </Button>
                  {row.hasFace && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => removeFace(row)}
                    >
                      مسح
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {!loading && !loadError && status.length === 0 && (
              <div className="face-note">لا يوجد أولاد في هذا الفصل.</div>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
