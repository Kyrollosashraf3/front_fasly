import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { usePageTitle } from '../../context/TitleContext'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState, Loading } from '../../components/ui/States'
import { BoyAPI, TeamAPI, WalletAPI } from '../../lib/endpoints'
import { formatDate, num } from '../../lib/format'
import './tokens.css'

const KIND_LABELS = {
  task_reward: 'مكافأة مسابقة',
  send: 'تحويل من الخادم',
  charge: 'شحن',
  deduct: 'خصم',
  trip_payment: 'دفع رحلة',
  refund: 'استرجاع',
}

/**
 * TokensPage — «الطايو»: محافظ الأولاد، طايو الفرق، وحد الفصل السنوي.
 *
 * كارد واحد فيه 3 أوضاع: طايو ولد، طايو فريق، ورصيد الفصل (لأمين المرحلة/الأدمن).
 * الشحن والخصم للولد أو الفريق بيأثر تلقائيًا على رصيد الفصل.
 */
export default function TokensPage() {
  usePageTitle('الطايو')
  const { user, classes, can, classReady } = useAuth()
  const toast = useToast()
  const canWrite = can.writeTokens(user)
  const canBudget = can.setTokenBudget(user)

  const [classId, setClassId] = useState('')
  const [budgets, setBudgets] = useState([])
  const [standings, setStandings] = useState([])
  const [teams, setTeams] = useState([])
  const [boys, setBoys] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [mode, setMode] = useState('boy')

  useEffect(() => {
    if (!classReady || !classes.length) return
    if (!classId || !classes.some((c) => String(c.id) === String(classId))) {
      setClassId(String(classes[0].id))
    }
  }, [classReady, classes, classId])

  const load = useCallback(async () => {
    if (!classId) return
    setLoading(true)
    try {
      const [budgetRows, standingRows, teamRows, boyRows] = await Promise.all([
        WalletAPI.budgets(classId),
        WalletAPI.teamStandings(classId),
        TeamAPI.list({ classId }),
        BoyAPI.list({ class_id: classId }),
      ])
      setBudgets(Array.isArray(budgetRows) ? budgetRows : [])
      setStandings(Array.isArray(standingRows) ? standingRows : [])
      setTeams(Array.isArray(teamRows) ? teamRows : [])
      setBoys(Array.isArray(boyRows) ? boyRows : [])
      setWalletTick((t) => t + 1)
      setError(null)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [classId])

  useEffect(() => {
    load()
  }, [load])

  const budget = budgets.find((b) => String(b.classId) === String(classId)) || null

  // ------------------------------------------------------------ class balance
  const [limit, setLimit] = useState('')
  const [budgetBusy, setBudgetBusy] = useState(false)

  const adjustBalance = async (direction) => {
    const amount = Number(limit)
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('أدخل عدد طايو صحيح.')
      return
    }
    const currentLimit = budget?.limitAmount || 0
    const remaining = budget?.remaining || 0
    if (direction === 'deduct' && amount > remaining) {
      toast.error(`رصيد الفصل ${remaining} طايو فقط.`)
      return
    }
    const nextLimit =
      direction === 'charge' ? currentLimit + amount : currentLimit - amount
    setBudgetBusy(true)
    try {
      await WalletAPI.setBudget({ classId: Number(classId), limitAmount: nextLimit })
      toast.success(direction === 'charge' ? 'اتشحن رصيد الفصل.' : 'اتخصم من رصيد الفصل.')
      setLimit('')
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBudgetBusy(false)
    }
  }

  // ------------------------------------------------------------ boy form
  const [boyId, setBoyId] = useState('')
  const [boyAction, setBoyAction] = useState('charge')
  const [boyAmount, setBoyAmount] = useState('')
  const [boyNote, setBoyNote] = useState('')
  const [boyNoteOpen, setBoyNoteOpen] = useState(false)
  const [boyBusy, setBoyBusy] = useState(false)
  const [boyBalance, setBoyBalance] = useState(null)
  const [boyBalanceBusy, setBoyBalanceBusy] = useState(false)
  const [walletTick, setWalletTick] = useState(0)

  useEffect(() => {
    if (activeMode !== 'boy' || !boyId) {
      setBoyBalance(null)
      return
    }
    let cancelled = false
    setBoyBalanceBusy(true)
    WalletAPI.boy(Number(boyId))
      .then((wallet) => {
        if (!cancelled) setBoyBalance(wallet?.balance ?? 0)
      })
      .catch(() => {
        if (!cancelled) setBoyBalance(null)
      })
      .finally(() => {
        if (!cancelled) setBoyBalanceBusy(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeMode, boyId, walletTick])

  const submitBoy = async (e) => {
    e.preventDefault()
    if (!boyId) return toast.error('اختر الولد.')
    const amount = Number(boyAmount)
    if (!Number.isFinite(amount) || amount <= 0) return toast.error('أدخل عدد طايو صحيح.')
    setBoyBusy(true)
    try {
      await WalletAPI.adjust({
        assignmentId: Number(boyId),
        direction: boyAction,
        amount,
        note: boyNote,
      })
      toast.success(
        boyAction === 'charge'
          ? 'اتشحن الطايو واتخصم من رصيد الفصل.'
          : 'اتخصم الطايو واتزود رصيد الفصل.',
      )
      setBoyAmount('')
      setBoyNote('')
      setBoyNoteOpen(false)
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBoyBusy(false)
    }
  }

  // ----------------------------------------------------------- team form
  const [teamId, setTeamId] = useState('')
  const selectedTeamStanding = standings.find((s) => String(s.teamId) === String(teamId)) || null
  const [teamAction, setTeamAction] = useState('charge')
  const [teamAmount, setTeamAmount] = useState('')
  const [teamNote, setTeamNote] = useState('')
  const [teamNoteOpen, setTeamNoteOpen] = useState(false)
  const [teamBusy, setTeamBusy] = useState(false)

  useEffect(() => {
    if (teams.length && !teams.some((t) => String(t.teamId) === String(teamId))) {
      setTeamId(String(teams[0].teamId))
    }
  }, [teams, teamId])

  const submitTeam = async (e) => {
    e.preventDefault()
    if (!teamId) return toast.error('اختر الفريق.')
    const amount = Number(teamAmount)
    if (!Number.isFinite(amount) || amount <= 0) return toast.error('أدخل عدد طايو صحيح.')
    setTeamBusy(true)
    try {
      await WalletAPI.teamAdjust({
        teamId: Number(teamId),
        direction: teamAction,
        amount,
        note: teamNote,
      })
      setTeamAmount('')
      setTeamNote('')
      setTeamNoteOpen(false)
      toast.success(
        teamAction === 'charge'
          ? 'اتشحن طايو للفريق واتخصم من رصيد الفصل.'
          : 'اتخصم طايو من الفريق واتزود رصيد الفصل.',
      )
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setTeamBusy(false)
    }
  }

  // --------------------------------------------------------- wallet view
  const [lookupId, setLookupId] = useState('')
  const [lookup, setLookup] = useState(null)
  const [lookupBusy, setLookupBusy] = useState(false)

  const openWallet = async () => {
    if (!lookupId) return toast.error('اختر ولد لعرض محفظته.')
    setLookupBusy(true)
    try {
      setLookup(await WalletAPI.boy(Number(lookupId)))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLookupBusy(false)
    }
  }

  const modes = [
    canWrite && { value: 'boy', label: 'طايو ولد' },
    canWrite && { value: 'team', label: 'طايو فريق' },
    canBudget && { value: 'class', label: 'رصيد الفصل' },
  ].filter(Boolean)
  const activeMode = modes.some((item) => item.value === mode) ? mode : modes[0]?.value

  return (
    <>
      <div className="page-head tokens__head">
        <div>
          <div className="page-head__sub">
            محافظ الأولاد وطايو الفرق — كمل مع الولد، والفريق بينتهي بنهاية السنة
          </div>
        </div>
      </div>

      {classes.length > 1 && (
        <div className="tokens__filterbar">
          <label className="tokens__filter">
            <span className="tokens__filter-label">اختر الفصل</span>
            <Select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              aria-label="اختر الفصل"
              searchable
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>
        </div>
      )}

      {loading ? (
        <Loading label="جارٍ تحميل الطايو..." />
      ) : error ? (
        <ErrorState error={error} onRetry={load} />
      ) : (
        <div className="tokens__grid">
          {/* كارد واحد: ولد / فريق / رصيد الفصل */}
          <section className="tokens__card tokens__card--wide">
            <div className="tokens__card-head">
              <div>
                <h3 className="tokens__title">الطايو</h3>
                <p className="tokens__subtitle">
                  {budget
                    ? `رصيد الفصل الحالي: ${num(budget.remaining)} طايو (المستخدم ${num(budget.used)})`
                    : 'لسه مفيش رصيد لهذا الفصل.'}
                </p>
              </div>
              <div className="tokens__toggle" role="tablist" aria-label="نوع الطايو">
                {modes.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    role="tab"
                    aria-selected={activeMode === opt.value}
                    className={`tokens__toggle-btn${activeMode === opt.value ? ' is-active' : ''}`}
                    onClick={() => setMode(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {activeMode === 'boy' && canWrite && (
              <form className="tokens__form" onSubmit={submitBoy}>
                <Field label="الولد" htmlFor="token-boy">
                  <Select
                    id="token-boy"
                    value={boyId}
                    onChange={(e) => setBoyId(e.target.value)}
                    searchable
                    searchPlaceholder="ابحث باسم الولد..."
                  >
                    <option value="">— اختر ولد —</option>
                    {boys.map((b) => (
                      <option key={b.assignmentId} value={b.assignmentId}>
                        {b.fullName}
                      </option>
                    ))}
                  </Select>
                </Field>
                {boyId && (
                  <p className="small muted" style={{ margin: 0 }}>
                    {boyBalanceBusy
                      ? 'جارٍ جلب الرصيد...'
                      : `رصيد الولد: ${num(boyBalance ?? 0)} طايو`}
                  </p>
                )}
                <div className="tokens__toggle">
                  {[
                    { value: 'charge', label: 'شحن' },
                    { value: 'deduct', label: 'خصم' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`tokens__toggle-btn${boyAction === opt.value ? ' is-active' : ''}`}
                      onClick={() => setBoyAction(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <Field label="عدد الطايو" htmlFor="token-boy-amount">
                  <Input
                    id="token-boy-amount"
                    type="number"
                    min="1"
                    dir="ltr"
                    value={boyAmount}
                    onChange={(e) => setBoyAmount(e.target.value)}
                  />
                </Field>
                <div className="tokens__note">
                  <button
                    type="button"
                    className="tokens__note-toggle"
                    aria-expanded={boyNoteOpen}
                    onClick={() => setBoyNoteOpen((open) => !open)}
                  >
                    <Icon name={boyNoteOpen ? 'close' : 'plus'} size={14} />
                    ملاحظة (اختياري)
                  </button>
                  {boyNoteOpen && (
                    <Textarea
                      id="token-boy-note"
                      rows={2}
                      placeholder="اكتب الملاحظة..."
                      value={boyNote}
                      onChange={(e) => setBoyNote(e.target.value)}
                      autoFocus
                    />
                  )}
                </div>
                <Button variant="primary" type="submit" loading={boyBusy}>
                  تنفيذ
                </Button>
              </form>
            )}

            {activeMode === 'team' && canWrite && (
              <form className="tokens__form" onSubmit={submitTeam}>
                <Field label="الفريق" htmlFor="token-team">
                  <Select
                    id="token-team"
                    value={teamId}
                    onChange={(e) => setTeamId(e.target.value)}
                    searchable
                  >
                    <option value="">— اختر فريق —</option>
                    {teams.map((t) => (
                      <option key={t.teamId} value={t.teamId}>
                        {t.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                {teamId && selectedTeamStanding && (
                  <p className="small muted" style={{ margin: 0 }}>
                    رصيد الفريق: {num(selectedTeamStanding.balance)} طايو
                  </p>
                )}
                <div className="tokens__toggle">
                  {[
                    { value: 'charge', label: 'شحن' },
                    { value: 'deduct', label: 'خصم' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`tokens__toggle-btn${teamAction === opt.value ? ' is-active' : ''}`}
                      onClick={() => setTeamAction(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <Field label="عدد الطايو" htmlFor="token-team-amount">
                  <Input
                    id="token-team-amount"
                    type="number"
                    min="1"
                    dir="ltr"
                    value={teamAmount}
                    onChange={(e) => setTeamAmount(e.target.value)}
                  />
                </Field>
                <div className="tokens__note">
                  <button
                    type="button"
                    className="tokens__note-toggle"
                    aria-expanded={teamNoteOpen}
                    onClick={() => setTeamNoteOpen((open) => !open)}
                  >
                    <Icon name={teamNoteOpen ? 'close' : 'plus'} size={14} />
                    ملاحظة (اختياري)
                  </button>
                  {teamNoteOpen && (
                    <Textarea
                      id="token-team-note"
                      rows={2}
                      placeholder="اكتب الملاحظة..."
                      value={teamNote}
                      onChange={(e) => setTeamNote(e.target.value)}
                      autoFocus
                    />
                  )}
                </div>
                <Button variant="primary" type="submit" loading={teamBusy}>
                  تنفيذ
                </Button>
              </form>
            )}

            {activeMode === 'class' && canBudget && (
              <>
                {budget ? (
                  <div className="tokens__stats">
                    <div className="tokens__stat tokens__stat--gold">
                      <span>رصيد الفصل</span>
                      <strong>{num(budget.remaining)}</strong>
                    </div>
                    <div className="tokens__stat">
                      <span>المستخدم</span>
                      <strong>{num(budget.used)}</strong>
                    </div>
                  </div>
                ) : (
                  <p className="small muted">لسه مفيش رصيد لهذا الفصل.</p>
                )}
                <div className="tokens__form">
                  <Field label="عدد الطايو" htmlFor="token-limit">
                    <Input
                      id="token-limit"
                      type="number"
                      min="1"
                      dir="ltr"
                      value={limit}
                      onChange={(e) => setLimit(e.target.value)}
                    />
                  </Field>
                  <div className="tokens__toggle">
                    <button
                      type="button"
                      className={`tokens__toggle-btn${budgetBusy ? '' : ' is-active'}`}
                      disabled={budgetBusy}
                      onClick={() => adjustBalance('charge')}
                    >
                      شحن رصيد الفصل
                    </button>
                    <button
                      type="button"
                      className="tokens__toggle-btn"
                      disabled={budgetBusy}
                      onClick={() => adjustBalance('deduct')}
                    >
                      خصم من رصيد الفصل
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* ترتيب الفرق */}
          <section className="tokens__card">
            <h3 className="tokens__title">ترتيب الفرق</h3>
            <div className="tokens__standings">
              <h4 className="tokens__subtitle">ترتيب الفرق — مجموع الطايو</h4>
              {standings.length === 0 ? (
                <EmptyState
                  icon="trophy"
                  title="لا توجد فرق"
                  message="أضف فرقًا للفصل من صفحة الفرق."
                  inline
                />
              ) : (
                <ol className="tokens__rank">
                  {standings.map((row, index) => (
                    <li key={row.teamId} className="tokens__rank-row">
                      <span className="tokens__rank-no">{index + 1}</span>
                      <span className="tokens__rank-name">{row.teamName}</span>
                      <Badge kind={index === 0 && row.totalReceived > 0 ? 'gold' : 'neutral'}>
                        استلم {num(row.totalReceived)} طايو
                      </Badge>
                      <span className="tokens__rank-balance">
                        الرصيد: <strong>{num(row.balance)}</strong>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

          {/* محفظة ولد */}
          <section className="tokens__card tokens__card--wide">
            <h3 className="tokens__title">محفظة ولد</h3>
            <div className="tokens__inline-form">
              <Field label="الولد" htmlFor="token-lookup">
                <Select
                  id="token-lookup"
                  value={lookupId}
                  onChange={(e) => setLookupId(e.target.value)}
                  searchable
                  searchPlaceholder="ابحث باسم الولد..."
                >
                  <option value="">— اختر ولد —</option>
                  {boys.map((b) => (
                    <option key={b.assignmentId} value={b.assignmentId}>
                      {b.fullName}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button variant="secondary" loading={lookupBusy} onClick={openWallet}>
                عرض المحفظة
              </Button>
            </div>

            {lookup && (
              <div className="tokens__wallet">
                <div className="tokens__wallet-head">
                  <span className="tokens__wallet-name">{lookup.fullName}</span>
                  <span className="tokens__wallet-balance">
                    {num(lookup.balance)} <small>طايو</small>
                  </span>
                </div>
                {lookup.transactions.length === 0 ? (
                  <p className="small muted">لسه مفيش حركات على المحفظة.</p>
                ) : (
                  <ul className="tokens__tx-list">
                    {lookup.transactions.map((tx) => (
                      <li key={tx.id} className="tokens__tx">
                        <span className={`tokens__tx-amount${tx.amount < 0 ? ' is-out' : ''}`}>
                          {tx.amount > 0 ? '+' : ''}
                          {num(tx.amount)}
                        </span>
                        <span className="tokens__tx-kind">
                          {KIND_LABELS[tx.kind] || tx.kind}
                        </span>
                        {tx.note && <span className="tokens__tx-note">{tx.note}</span>}
                        <span className="tokens__tx-date">{formatDate(tx.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  )
}
