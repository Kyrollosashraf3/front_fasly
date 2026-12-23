import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { Icon } from '../../components/ui/Icon'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { FaceAPI } from '../../lib/endpoints'
import { formatDate } from '../../lib/format'

/** Camera preview + capture button; stops the tracks as soon as it unmounts. */
function CameraBox({ active, onFile, busy, label }) {
  const videoRef = useRef(null)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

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
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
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
  }, [active])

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
        <video ref={videoRef} className="face-camera__video" playsInline muted autoPlay />
        {!ready && !error && <div className="face-camera__hint">جاري فتح الكاميرا...</div>}
        {error && <div className="face-camera__hint is-error">{error}</div>}
      </div>
      {label && <div className="face-camera__label">{label}</div>}
      <Button
        variant="accent"
        disabled={!ready || busy || Boolean(error)}
        loading={busy}
        onClick={capture}
        icon={<Icon name="check" size={16} />}
      >
        {busy ? 'جاري التحقق...' : 'التقاط الصورة'}
      </Button>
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

  useEffect(() => {
    if (!open) {
      setCaptureFor(null)
      setBusy(false)
      return
    }
    setTab('attendance')
    setLastResult(null)
    setCaptureFor(null)
    loadStatus()
  }, [open, loadStatus])

  if (!open) return null

  const registeredCount = status.filter((row) => row.hasFace).length

  const handleAttendanceFile = async (file) => {
    setBusy(true)
    try {
      const res = await FaceAPI.match(classId, file)
      if (res.matched && res.assignmentId) {
        sheet.setMark(res.assignmentId, { present: true })
        setLastResult({
          ok: true,
          name: res.fullName,
          score: res.score,
          text: `تم تعليم ${res.fullName} حاضر. متنساش تحفظ الحضور.`,
        })
        toast.success(`تم تسجيل حضور ${res.fullName}`)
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
            وجّه الكاميرا ناحية الولد واضغط «التقاط الصورة». لو الوجه متطابق مع ولد مسجل،
            هيتعلّم حاضر في كشف اليوم — وبعدها اضغط «حفظ الحضور» كالمعتاد.
          </p>
          <CameraBox
            active={open && tab === 'attendance'}
            busy={busy}
            onFile={handleAttendanceFile}
            label="كاميرا تسجيل الحضور"
          />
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
                  {row.hasFace ? 'الوجه مسجل' : 'بدون وجه'}
                </span>
                <div className="face-row__actions">
                  <Button
                    variant={row.hasFace ? 'secondary' : 'primary'}
                    size="sm"
                    disabled={busy}
                    onClick={() => setCaptureFor(row)}
                  >
                    {row.hasFace ? 'إعادة التسجيل' : 'تسجيل الوجه'}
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
