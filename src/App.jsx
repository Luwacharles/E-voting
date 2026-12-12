import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Bell,
  Building2,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  CircleCheck,
  CircleX,
  ClipboardList,
  Clock3,
  Eye,
  Fingerprint,
  Flag,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  LockKeyhole,
  LogIn,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  UserCheck,
  Vote,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { apiRequest } from './api'
import { demoPositions } from './demoData'
import './App.css'

const routeTitles = {
  home: 'Welcome',
  about: 'About ACUSA',
  election: 'Election information',
  candidates: 'Candidate directory',
  candidateProfile: 'Candidate manifesto',
  login: 'Student login',
  adminLogin: 'Administrator login',
  adminSetup: 'First administrator setup',
  register: 'Student registration',
  student: 'Student dashboard',
  ballot: 'Positions & candidates',
  ballotReview: 'Review ballot',
  ballotConfirmation: 'Vote confirmation',
  admin: 'Admin dashboard',
  adminElections: 'Election management',
  adminCandidates: 'Candidate management',
  adminRegistrations: 'Registration review',
  voters: 'Voter management',
  results: 'Election results',
  adminResults: 'Results management',
  audit: 'Audit logs',
  adminSettings: 'Admin settings',
  profile: 'My profile',
}

const routePaths = {
  '/': 'home',
  '/about': 'about',
  '/election': 'election',
  '/candidates': 'candidates',
  '/login': 'login',
  '/admin/login': 'adminLogin',
  '/admin/setup': 'adminSetup',
  '/register': 'register',
  '/student': 'student',
  '/ballot': 'ballot',
  '/ballot/review': 'ballotReview',
  '/ballot/confirmation': 'ballotConfirmation',
  '/admin': 'admin',
  '/admin/elections': 'adminElections',
  '/admin/candidates': 'adminCandidates',
  '/admin/registrations': 'adminRegistrations',
  '/admin/voters': 'voters',
  '/results': 'results',
  '/admin/results': 'adminResults',
  '/admin/audit': 'audit',
  '/admin/settings': 'adminSettings',
  '/profile': 'profile',
}

const EMPTY_BALLOT_POSITIONS = []

function currentRoute() {
  const hashPath = window.location.hash.replace(/^#/, '') || '/'
  if (hashPath.startsWith('/candidates/')) return 'candidateProfile'
  return routePaths[hashPath] || 'home'
}

function App() {
  const [page, setPage] = useState(currentRoute)
  const [apiStatus, setApiStatus] = useState('checking')
  const [authUser, setAuthUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [ballotSelections, setBallotSelections] = useState({})
  const [ballotReceipt, setBallotReceipt] = useState(null)

  useEffect(() => {
    const syncRoute = () => {
      setPage(currentRoute())
      setMenuOpen(false)
    }
    window.addEventListener('hashchange', syncRoute)
    return () => window.removeEventListener('hashchange', syncRoute)
  }, [])

  useEffect(() => {
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8787'
    const controller = new AbortController()
    fetch(`${apiUrl}/api/health`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('API unavailable')
        return response.json()
      })
      .then(() => setApiStatus('online'))
      .catch((error) => {
        if (error.name !== 'AbortError') setApiStatus('offline')
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    let active = true
    apiRequest('/api/auth/me')
      .then(({ user }) => {
        if (active) setAuthUser(user)
      })
      .catch((error) => {
        if (active && error.status !== 401) setNotice('Could not restore your sign-in. Please try again.')
      })
      .finally(() => {
        if (active) setAuthReady(true)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(''), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])

  const notify = (message) => setNotice(message)
  const adminPages = ['admin', 'adminElections', 'adminCandidates', 'adminRegistrations', 'voters', 'adminResults', 'audit', 'adminSettings']
  const studentPages = ['student', 'ballot', 'ballotReview', 'ballotConfirmation', 'results', 'profile']
  const requiresAdmin = adminPages.includes(page)
  const requiresStudent = studentPages.includes(page)
  const authorized = (!requiresAdmin && !requiresStudent) || (
    authUser && (requiresAdmin
      ? authUser.role === 'admin' || authUser.role === 'super_admin'
      : authUser.role === 'student')
  )

  useEffect(() => {
    if (!authReady || authorized) return
    const destination = requiresAdmin ? '/admin/login' : '/login'
    if (window.location.hash !== `#${destination}`) window.location.hash = destination
  }, [authReady, authorized, requiresAdmin])

  async function logout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', body: {} })
      setAuthUser(null)
      setBallotSelections({})
      setBallotReceipt(null)
      window.location.hash = '/'
    } catch (error) {
      notify(error.message)
    }
  }

  function loginSucceeded(user) {
    setAuthUser(user)
    setAuthReady(true)
    window.location.hash = user.role === 'student' ? '/student' : '/admin'
  }

  const isWorkspace = ['student', 'ballot', 'ballotReview', 'ballotConfirmation', 'admin', 'adminElections', 'adminCandidates', 'adminRegistrations', 'voters', 'results', 'adminResults', 'audit', 'adminSettings', 'profile'].includes(page)
  let pageContent = null
  if (page === 'home') pageContent = <Landing navigate={(path) => { window.location.hash = path }} />
  else if (page === 'about') pageContent = <AboutPage />
  else if (page === 'election') pageContent = <ElectionInfo navigate={(path) => { window.location.hash = path }} />
  else if (page === 'candidates') pageContent = <CandidateDirectory />
  else if (page === 'candidateProfile') pageContent = <CandidateProfile slug={window.location.hash.replace(/^#\/candidates\//, '')} />
  else if (page === 'login' || page === 'adminLogin') pageContent = <LoginPage portal={page === 'adminLogin' ? 'admin' : 'student'} onLogin={loginSucceeded} />
  else if (page === 'adminSetup') pageContent = <AdminSetupPage onLogin={loginSucceeded} />
  else if (page === 'register') pageContent = <RegistrationPage />
  else if (page === 'student') pageContent = <StudentDashboard navigate={(path) => { window.location.hash = path }} />
  else if (page === 'ballot') pageContent = <BallotPage selections={ballotSelections} setSelections={setBallotSelections} />
  else if (page === 'ballotReview') pageContent = <BallotReview selections={ballotSelections} />
  else if (page === 'ballotConfirmation') pageContent = <BallotConfirmation selections={ballotSelections} setSelections={setBallotSelections} receipt={ballotReceipt} setReceipt={setBallotReceipt} />
  else if (page === 'admin') pageContent = <AdminDashboard navigate={(path) => { window.location.hash = path }} />
  else if (page === 'adminRegistrations') pageContent = <RegistrationReview />
  else if (page === 'adminElections') pageContent = <ElectionManagement notify={notify} />
  else if (page === 'adminCandidates') pageContent = <CandidateManagement notify={notify} />
  else if (page === 'voters') pageContent = <VoterManagement />
  else if (page === 'results') pageContent = <ResultsPage />
  else if (page === 'adminResults') pageContent = <AdminResultsPage />
  else if (page === 'audit') pageContent = <AuditLogPage />
  else if (page === 'adminSettings') pageContent = <AdminSettings />
  else if (page === 'profile') pageContent = <ProfilePage />
  if ((requiresAdmin || requiresStudent) && (!authReady || !authorized)) {
    pageContent = <div className="dashboard-page"><div className="table-empty"><LockKeyhole size={23} /><b>{authReady ? 'Sign-in required' : 'Checking your sign-in'}</b><span>{authReady ? 'This area is available only to the appropriate authenticated account.' : 'Please wait while we verify your session.'}</span></div></div>
  }

  return (
    <div className="app-shell">
      {isWorkspace ? (
        <Workspace page={page} apiStatus={apiStatus} menuOpen={menuOpen} setMenuOpen={setMenuOpen} notify={notify} user={authUser} onLogout={logout}>
          <main className="workspace-main">{pageContent}</main>
        </Workspace>
      ) : (
        <>
          <PublicHeader apiStatus={apiStatus} menuOpen={menuOpen} setMenuOpen={setMenuOpen} />
          <main className="public-main">{pageContent}</main>
        </>
      )}
      {notice && <div className="toast" role="status">{notice}</div>}
    </div>
  )
}

function Brand({ compact = false }) {
  return (
    <a className="brand" href="#/" aria-label="ACUSA Election home">
      <span className="brand-mark"><Vote size={20} strokeWidth={2.2} /></span>
      <span className="brand-name">
        <strong>ACUSA <b>Election</b></strong>
        {!compact && <small>Ajayi Crowther University</small>}
      </span>
    </a>
  )
}

function ApiBadge({ status }) {
  const label = status === 'checking' ? 'Connecting to API' : status === 'online' ? 'API connected' : 'API unavailable'
  return <span className={`api-badge api-${status}`}><i aria-hidden="true" />{label}</span>
}

function PublicHeader({ apiStatus, menuOpen, setMenuOpen }) {
  return (
    <header className="public-header">
      <Brand />
      <button className="mobile-menu" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
        {menuOpen ? <X size={21} /> : <Menu size={21} />}
      </button>
      <nav className={`public-nav ${menuOpen ? 'nav-open' : ''}`} aria-label="Main navigation">
        <a href="#/">Home</a>
        <a href="#/about">About ACUSA</a>
        <a href="#/election">Election</a>
        <a href="#/candidates">Candidates</a>
        <ApiBadge status={apiStatus} />
        <a className="nav-register" href="#/register">Create account</a>
        <a className="button button-navy nav-login" href="#/login"><LogIn size={16} /> Student login</a>
      </nav>
    </header>
  )
}

function Landing({ navigate }) {
  return (
    <>
      <section className="landing-hero">
        <div className="landing-inner">
          <div className="landing-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> ACUSA Elections</div>
            <h1>A stronger student voice starts <span>with your vote.</span></h1>
            <p>A secure, transparent way for Ajayi Crowther University students to take part in the elections that shape their association.</p>
            <div className="hero-actions">
              <a className="button button-gold" href="#/login">Access student portal <ArrowRight size={17} /></a>
              <a className="text-link light-link" href="#/election">Explore the election <ArrowUpRight size={16} /></a>
            </div>
            <div className="trust-line"><ShieldCheck size={17} /> Built for ACU. Designed around your voice.</div>
          </div>
          <div className="hero-art" aria-label="Election security illustration">
            <div className="art-glow" />
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="art-card ballot-illustration">
              <div className="art-card-top"><span className="mini-seal"><GraduationCap size={17} /></span><span>ACUSA<br /><b>BALLOT</b></span><span className="art-dots">•••</span></div>
              <div className="art-rule" />
              <div className="art-vote-row"><span className="radio checked"><CheckCircle2 size={16} /></span><span><b>President</b><small>Your choice matters</small></span></div>
              <div className="art-vote-row"><span className="radio"><span /></span><span><b>Vice President</b><small>Choose your representative</small></span></div>
              <div className="art-vote-row"><span className="radio"><span /></span><span><b>General Secretary</b><small>Every position counts</small></span></div>
              <div className="art-submit"><ShieldCheck size={15} /> Private and secure</div>
            </div>
            <div className="floating-seal"><ShieldCheck size={27} /><span>YOUR<br /><b>VOTE</b></span></div>
            <div className="art-spark spark-one">✦</div><div className="art-spark spark-two">✦</div>
          </div>
        </div>
        <div className="hero-bottom">
          <span>AJAYI CROWTHER UNIVERSITY</span><i /><span>STUDENTS' ASSOCIATION</span><i /><span>OYO, NIGERIA</span>
        </div>
      </section>

      <section className="landing-content">
        <div className="section-heading">
          <div><span className="section-kicker">A vote you can trust</span><h2>Student leadership,<br />chosen by students.</h2></div>
          <p>One university community. Multiple positions. A clear, secure process from candidate information to official results.</p>
        </div>
        <div className="value-grid">
          <article className="value-card"><span className="value-icon"><Fingerprint size={21} /></span><h3>Your eligibility matters</h3><p>Voting access is designed for eligible Ajayi Crowther University students.</p></article>
          <article className="value-card"><span className="value-icon gold-icon"><LockKeyhole size={21} /></span><h3>Your ballot stays private</h3><p>Participation can be confirmed without displaying individual ballot choices.</p></article>
          <article className="value-card"><span className="value-icon"><Flag size={21} /></span><h3>Every position counts</h3><p>Review candidates and make a separate selection for each elective position.</p></article>
        </div>
        <div className="info-banner">
          <div className="info-banner-icon"><CircleHelp size={20} /></div>
          <div><strong>New to ACUSA Election?</strong><span>Learn how the election process works and what to expect.</span></div>
          <button className="text-link" onClick={() => navigate('/election')}>Election guide <ArrowRight size={16} /></button>
        </div>
      </section>
      <PublicFooter />
    </>
  )
}

function PublicFooter() {
  return (
    <footer className="public-footer">
      <Brand compact />
      <span>ACUSA Election · Ajayi Crowther University, Oyo</span>
      <span className="footer-note"><Shield size={14} /> An official student election platform</span>
    </footer>
  )
}

function PageIntro({ eyebrow, title, description, children }) {
  return (
    <section className="page-intro">
      <span className="section-kicker">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
    </section>
  )
}

function ElectionInfo({ navigate }) {
  return (
    <div className="content-page">
      <PageIntro eyebrow="Your election guide" title={<>Your voice. Your <span className="text-gold">ACUSA.</span></>} description="Everything you need to understand how ACUSA elections work, from eligibility through the announcement of official results." />
      <div className="election-status-card">
        <div className="status-icon"><Clock3 size={23} /></div>
        <div><span className="card-kicker">Current election</span><h2>Election details will appear here</h2><p>No election has been published yet. Check back for official dates and updates.</p></div>
        <span className="pill pill-neutral">Not announced</span>
      </div>
      <div className="guide-grid">
        <article className="guide-card"><span className="step-number">01</span><h3>Check eligibility</h3><p>Sign in with your matriculation number to check eligibility for the current ACUSA election.</p><Fingerprint size={23} /></article>
        <article className="guide-card"><span className="step-number">02</span><h3>Review candidates</h3><p>Read candidate profiles and manifestos for each position before making your selections.</p><BookOpen size={23} /></article>
        <article className="guide-card"><span className="step-number">03</span><h3>Cast your ballot</h3><p>Choose one candidate per position, review your ballot and confirm it before submission.</p><Vote size={23} /></article>
        <article className="guide-card"><span className="step-number">04</span><h3>See official results</h3><p>Results are shared with students after the election closes and results are officially published.</p><Award size={23} /></article>
      </div>
      <div className="content-cta"><div><h2>Ready to take part?</h2><p>Student sign-in will verify your eligibility when authentication is available.</p></div><button className="button button-navy" onClick={() => navigate('/login')}>Go to student login <ArrowRight size={16} /></button></div>
      <PublicFooter />
    </div>
  )
}

function CandidateDirectory() {
  const [query, setQuery] = useState('')
  const [positionFilter, setPositionFilter] = useState('all')
  const candidates = demoPositions.flatMap((position) =>
    position.candidates.map((candidate) => ({ ...candidate, positionName: position.name })),
  )
  const visibleCandidates = candidates.filter((candidate) => {
    const matchesPosition = positionFilter === 'all' || candidate.positionName === positionFilter
    const searchText = `${candidate.name} ${candidate.department} ${candidate.positionName}`.toLowerCase()
    return matchesPosition && searchText.includes(query.toLowerCase().trim())
  })

  return (
    <div className="content-page">
      <PageIntro eyebrow="Meet the candidates" title="Candidate directory" description="Explore fictional preview profiles and learn how candidate information will be presented for ACUSA elections." />
      <div className="demo-banner directory-demo"><Eye size={16} /><span><b>Fictional preview data</b> These sample candidates are not real students or election records.</span></div>
      <div className="directory-toolbar">
        <div className="search-field"><Search size={18} /><input aria-label="Search candidates" placeholder="Search candidates or positions" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <label className="select-button filter-select">
          <span className="sr-only">Filter by position</span>
          <select aria-label="Filter by position" value={positionFilter} onChange={(event) => setPositionFilter(event.target.value)}>
            <option value="all">All positions</option>
            {demoPositions.map((position) => <option key={position.id} value={position.name}>{position.name}</option>)}
          </select>
          <ChevronDown size={16} />
        </label>
      </div>
      {visibleCandidates.length ? (
        <div className="candidate-grid">
          {visibleCandidates.map((candidate) => (
            <article className="candidate-card" key={candidate.id}>
              <div className="candidate-card-top"><span className="candidate-avatar">{candidate.initials}</span><span className="pill pill-neutral">{candidate.positionName}</span></div>
              <h2>{candidate.name}</h2>
              <p>{candidate.department} · {candidate.level} level</p>
              <div className="candidate-card-rule" />
              <span className="candidate-manifesto-label">CANDIDATE MANIFESTO</span>
              <p className="candidate-manifesto-summary">{candidate.manifesto}</p>
              <a className="panel-link" href={`#/candidates/${candidate.id}`}>Read full manifesto <ArrowRight size={15} /></a>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state candidate-no-results"><div className="empty-icon"><Users size={25} /></div><h2>No matching candidates</h2><p>Try a different search term or position.</p></div>
      )}
      <PublicFooter />
    </div>
  )
}

function CandidateProfile({ slug }) {
  const candidate = demoPositions.flatMap((position) =>
    position.candidates.map((entry) => ({ ...entry, positionName: position.name })),
  ).find((entry) => entry.id === slug)

  if (!candidate) {
    return (
      <div className="content-page">
        <div className="empty-state candidate-no-results"><div className="empty-icon"><Users size={25} /></div><h2>Candidate not found</h2><p>This profile is not available in the fictional preview.</p><a className="button button-outline" href="#/candidates">Back to candidates</a></div>
        <PublicFooter />
      </div>
    )
  }

  return (
    <div className="content-page">
      <PageIntro eyebrow="Candidate profile · fictional preview" title={candidate.positionName} description="Candidate profile and manifesto preview. This is sample information, not an actual ACUSA candidacy." />
      <div className="demo-banner directory-demo"><Eye size={16} /><span><b>Fictional preview data</b> This profile does not represent a real student or election record.</span></div>
      <article className="candidate-profile-card">
        <a className="back-link" href="#/candidates"><ArrowLeft size={16} /> All candidates</a>
        <div className="profile-candidate-header"><span className="candidate-avatar large-avatar">{candidate.initials}</span><div><span className="section-kicker">CANDIDATE FOR {candidate.positionName.toUpperCase()}</span><h2>{candidate.name}</h2><p>{candidate.department} · {candidate.level} level</p></div></div>
        <div className="candidate-card-rule" />
        <span className="candidate-manifesto-label">MANIFESTO</span>
        <p className="full-manifesto">{candidate.manifesto}</p>
        <div className="candidate-profile-note"><ShieldCheck size={17} /> Candidate approvals and manifestos will be managed by election administrators.</div>
      </article>
      <PublicFooter />
    </div>
  )
}

function AboutPage() {
  return (
    <div className="content-page">
      <PageIntro eyebrow="About ACUSA" title={<>One university.<br /><span className="text-gold">One student voice.</span></>} description="ACUSA is the Ajayi Crowther University Students' Association, representing students and supporting a connected campus community." />
      <div className="about-content">
        <section className="about-intro-card"><span className="about-icon"><Building2 size={22} /></span><div><span className="section-kicker">AJAYI CROWTHER UNIVERSITY · OYO</span><h2>Student leadership, chosen together.</h2><p>ACUSA Election is being designed to help eligible ACU students learn about candidates, participate in association elections, and find official results after they are released.</p></div></section>
        <div className="about-value-grid">
          <article><Fingerprint size={21} /><h3>Eligibility first</h3><p>Student accounts and election eligibility are reviewed separately.</p></article>
          <article><LockKeyhole size={21} /><h3>Privacy by design</h3><p>Participation status should not expose an individual student's choices.</p></article>
          <article><ClipboardList size={21} /><h3>Transparent process</h3><p>Election administration actions and official result publication are designed to be auditable.</p></article>
        </div>
        <div className="about-note"><CircleHelp size={17} /><span>This portfolio build is in progress. No live ACUSA election is currently published through this preview.</span></div>
      </div>
      <PublicFooter />
    </div>
  )
}

function LoginPage({ portal, onLogin }) {
  const [matricNumber, setMatricNumber] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage('')
    setSubmitting(true)
    try {
      const { user } = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { matricNumber, password, portal },
      })
      onLogin(user)
    } catch (error) {
      setMessage(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  const isAdmin = portal === 'admin'
  return (
    <section className="login-page">
      <div className="login-aside">
        <Brand />
        <div className="login-aside-copy">
          <span className="eyebrow">{isAdmin ? 'ACUSA election administration' : 'The ACUSA student portal'}</span>
          <h1>{isAdmin ? 'Manage with confidence.' : 'Make your voice count.'}</h1>
          <p>{isAdmin ? 'Sign in with your administrator account to review student registrations and manage election operations.' : "Sign in to check election information and participate in your students' association election."}</p>
          <div className="login-assurance"><ShieldCheck size={19} /><span><b>Private by design</b><small>Your ballot choices are not displayed on your student profile.</small></span></div>
        </div>
        <span className="login-aside-footer">Ajayi Crowther University · Oyo, Nigeria</span>
      </div>
      <div className="login-form-wrap">
        <div className="login-form-card">
          <a className="back-link" href="#/"><ArrowLeft size={16} /> Back to home</a>
          <span className="section-kicker">{isAdmin ? 'Administrator access' : 'Student access'}</span>
          <h2>Welcome back</h2>
          <p className="form-description">Use your ACU matriculation details to continue.</p>
          <form onSubmit={handleSubmit}>
            <label htmlFor="matric">Matriculation number</label>
            <input id="matric" autoComplete="username" placeholder="e.g. ACU/2022/0123" value={matricNumber} onChange={(event) => setMatricNumber(event.target.value)} />
            <div className="password-label"><label htmlFor="password">Password</label><a href="#/login" onClick={(event) => { event.preventDefault(); setMessage('Password recovery is not available yet. Contact the ACUSA election support team.') }}>Forgot password?</a></div>
            <div className="password-input"><input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></div>
            {message && <div className="register-message message-error" role="alert">{message}</div>}
            <button type="submit" className="button button-navy login-submit" disabled={submitting}>{submitting ? 'Signing in...' : 'Sign in'} <ArrowRight size={17} /></button>
          </form>
          <div className="login-notice"><LockKeyhole size={16} /><span>Secure {isAdmin ? 'administrator' : 'student'} access. Never share your password with anyone.</span></div>
          {isAdmin ? (
            <p className="login-register">First administrator? <a href="#/admin/setup">Complete one-time setup</a></p>
          ) : (
            <p className="login-register">New to ACUSA Election? <a href="#/register">Create a student account</a></p>
          )}
          {!isAdmin && <p className="login-register">Are you an administrator? <a href="#/admin/login">Administrator sign-in</a></p>}
          <p className="login-help">Need help? Contact the ACUSA election support team.</p>
        </div>
      </div>
    </section>
  )
}

function AdminSetupPage({ onLogin }) {
  const [available, setAvailable] = useState(null)
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    apiRequest('/api/auth/bootstrap-status')
      .then(({ available: isAvailable }) => setAvailable(isAvailable))
      .catch((error) => {
        setAvailable(false)
        setMessage(error.message)
      })
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    setSubmitting(true)
    setMessage('')
    try {
      const { user } = await apiRequest('/api/auth/bootstrap-admin', {
        method: 'POST',
        bootstrap: true,
        headers: { Authorization: `Bearer ${formData.get('bootstrapToken')}` },
        body: {
          firstName: formData.get('firstName'),
          lastName: formData.get('lastName'),
          matricNumber: formData.get('matricNumber'),
          email: formData.get('email'),
          department: formData.get('department'),
          level: formData.get('level'),
          password: formData.get('password'),
        },
      })
      onLogin(user)
    } catch (error) {
      setMessage(error.message)
      setAvailable(error.status === 409 ? false : available)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="login-page">
      <div className="login-aside">
        <Brand />
        <div className="login-aside-copy">
          <span className="eyebrow">One-time secure setup</span>
          <h1>Establish administrator access.</h1>
          <p>The first administrator account is created only when the server-side bootstrap token is configured and supplied.</p>
          <div className="login-assurance"><ShieldCheck size={19} /><span><b>Single use</b><small>Once an administrator exists, this setup route is permanently disabled.</small></span></div>
        </div>
        <span className="login-aside-footer">Ajayi Crowther University · Oyo, Nigeria</span>
      </div>
      <div className="login-form-wrap">
        <div className="login-form-card register-form-card">
          <a className="back-link" href="#/admin/login"><ArrowLeft size={16} /> Administrator sign-in</a>
          <span className="section-kicker">First administrator</span>
          <h2>One-time setup</h2>
          <p className="form-description">Create the initial full-permission administrator account.</p>
          {available === null ? (
            <div className="login-notice" role="status">Checking whether one-time setup is available...</div>
          ) : available ? (
            <form onSubmit={handleSubmit}>
              <div className="register-field-grid">
                <div><label htmlFor="adminFirstName">First name</label><input id="adminFirstName" name="firstName" required maxLength="80" autoComplete="given-name" /></div>
                <div><label htmlFor="adminLastName">Last name</label><input id="adminLastName" name="lastName" required maxLength="80" autoComplete="family-name" /></div>
                <div><label htmlFor="adminMatric">Matriculation number</label><input id="adminMatric" name="matricNumber" required maxLength="32" autoComplete="off" /></div>
                <div><label htmlFor="adminEmail">Email address</label><input id="adminEmail" name="email" type="email" required maxLength="254" autoComplete="email" /></div>
                <div><label htmlFor="adminDepartment">Department</label><input id="adminDepartment" name="department" required maxLength="120" /></div>
                <div><label htmlFor="adminLevel">Level</label><input id="adminLevel" name="level" required maxLength="20" /></div>
                <div><label htmlFor="bootstrapToken">One-time bootstrap token</label><input id="bootstrapToken" name="bootstrapToken" type="password" required autoComplete="off" /></div>
                <div><label htmlFor="adminPassword">Create password</label><input id="adminPassword" name="password" type="password" required minLength="12" maxLength="128" autoComplete="new-password" /></div>
              </div>
              {message && <div className="register-message message-error" role="alert">{message}</div>}
              <button type="submit" className="button button-navy login-submit" disabled={submitting}>{submitting ? 'Creating account...' : 'Create first administrator'} <ArrowRight size={17} /></button>
            </form>
          ) : (
            <div className="login-notice" role="status">
              <LockKeyhole size={16} />
              <span>{message || 'Setup is unavailable because a first administrator already exists or the server bootstrap token has not been configured.'}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function RegistrationPage() {
  const [formMessage, setFormMessage] = useState('')
  const [messageType, setMessageType] = useState('info')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    if (formData.get('password') !== formData.get('confirmPassword')) {
      setMessageType('error')
      setFormMessage('The passwords do not match. Check them and try again.')
      return
    }

    setSubmitting(true)
    setFormMessage('')
    try {
      const { message } = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: {
          firstName: formData.get('firstName'),
          lastName: formData.get('lastName'),
          matricNumber: formData.get('matricNumber'),
          email: formData.get('email'),
          department: formData.get('department'),
          level: formData.get('level'),
          password: formData.get('password'),
        },
      })
      form.reset()
      setMessageType('success')
      setFormMessage(message)
    } catch (error) {
      setMessageType('error')
      setFormMessage(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="login-page register-page">
      <div className="login-aside">
        <Brand />
        <div className="login-aside-copy">
          <span className="eyebrow">Join the ACUSA student portal</span>
          <h1>Get ready to have your say.</h1>
          <p>Create a student account to access ACUSA election information and participate when eligible.</p>
          <div className="login-assurance"><ShieldCheck size={19} /><span><b>Verified before activation</b><small>New accounts will be reviewed by an administrator. Registration alone does not grant voting eligibility.</small></span></div>
        </div>
        <span className="login-aside-footer">Ajayi Crowther University · Oyo, Nigeria</span>
      </div>
      <div className="login-form-wrap">
        <div className="login-form-card register-form-card">
          <a className="back-link" href="#/login"><ArrowLeft size={16} /> Back to student login</a>
          <span className="section-kicker">Student registration</span>
          <h2>Create your account</h2>
          <p className="form-description">Enter your ACU student details. An administrator will verify your request.</p>
          <form onSubmit={handleSubmit}>
            <div className="register-field-grid">
              <div><label htmlFor="firstName">First name</label><input id="firstName" name="firstName" autoComplete="given-name" maxLength="80" required placeholder="Your first name" /></div>
              <div><label htmlFor="lastName">Last name</label><input id="lastName" name="lastName" autoComplete="family-name" maxLength="80" required placeholder="Your last name" /></div>
              <div><label htmlFor="registerMatric">Matriculation number</label><input id="registerMatric" name="matricNumber" autoComplete="off" maxLength="32" required placeholder="e.g. ACU/2022/0123" /></div>
              <div><label htmlFor="studentEmail">Email address</label><input id="studentEmail" name="email" type="email" autoComplete="email" maxLength="254" required placeholder="you@example.com" /></div>
              <div><label htmlFor="department">Department</label><input id="department" name="department" autoComplete="off" maxLength="120" required placeholder="Your department" /></div>
              <div><label htmlFor="level">Current level</label><select id="level" name="level" defaultValue="" required><option value="" disabled>Select level</option><option value="100">100 level</option><option value="200">200 level</option><option value="300">300 level</option><option value="400">400 level</option><option value="500">500 level</option><option value="600">600 level</option></select></div>
              <div><label htmlFor="registerPassword">Create password</label><input id="registerPassword" name="password" type="password" autoComplete="new-password" minLength="12" maxLength="128" required placeholder="At least 12 characters" /></div>
              <div><label htmlFor="confirmPassword">Confirm password</label><input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength="12" maxLength="128" required placeholder="Re-enter your password" /></div>
            </div>
            {formMessage && <div className={`register-message message-${messageType}`} role="status">{formMessage}</div>}
            <button type="submit" className="button button-navy login-submit" disabled={submitting}>{submitting ? 'Submitting request...' : 'Request account verification'} <ArrowRight size={17} /></button>
          </form>
          <div className="login-notice"><LockKeyhole size={16} /><span>Your password is securely hashed. A pending account cannot sign in until an administrator approves it.</span></div>
          <p className="login-register">Already have an account? <a href="#/login">Sign in</a></p>
        </div>
      </div>
    </section>
  )
}

function useCurrentStudentBallot() {
  const [ballot, setBallot] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('/api/student/ballot/current')
      .then((result) => {
        if (active) {
          setBallot(result)
          setError('')
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  return { ballot, loading, error }
}

function Workspace({ page, apiStatus, menuOpen, setMenuOpen, notify, user, onLogout, children }) {
  const isAdmin = ['admin', 'adminElections', 'adminCandidates', 'adminRegistrations', 'voters', 'adminResults', 'audit', 'adminSettings'].includes(page)
  const menuItems = isAdmin
    ? [
      { label: 'Overview', path: '/admin', icon: LayoutDashboard },
      { label: 'Elections', path: '/admin/elections', icon: Flag },
      { label: 'Candidates', path: '/admin/candidates', icon: Users },
      { label: 'Registration review', path: '/admin/registrations', icon: UserCheck },
      { label: 'Voters', path: '/admin/voters', icon: GraduationCap },
      { label: 'Results', path: '/admin/results', icon: Award },
      { label: 'Audit log', path: '/admin/audit', icon: ClipboardList },
      { label: 'Settings', path: '/admin/settings', icon: Settings },
    ]
    : [
      { label: 'Overview', path: '/student', icon: LayoutDashboard },
      { label: 'Positions & candidates', path: '/ballot', icon: Vote },
      { label: 'Election information', path: '/election', icon: BookOpen },
      { label: 'Election results', path: '/results', icon: Award },
      { label: 'My profile', path: '/profile', icon: GraduationCap },
    ]
  return (
    <div className="workspace">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand"><Brand /></div>
        <div className="sidebar-label">{isAdmin ? 'ADMINISTRATION' : 'STUDENT PORTAL'}</div>
        <nav className="sidebar-nav" aria-label="Dashboard navigation">
          {menuItems.map(({ label, path, icon: Icon }) => (
            <a key={path} className={window.location.hash === `#${path}` ? 'active' : ''} href={`#${path}`} onClick={() => setMenuOpen(false)}>
              <Icon size={18} /><span>{label}</span>
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <ApiBadge status={apiStatus} />
          <div className="sidebar-user">
            <span className="avatar">{`${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`}</span>
            <span><b>{user ? `${user.firstName} ${user.lastName}` : 'Account'}</b><small>{user?.matricNumber || ''}</small></span>
          </div>
        </div>
      </aside>
      {menuOpen && <button className="sidebar-scrim" aria-label="Close dashboard navigation" onClick={() => setMenuOpen(false)} />}
      <div className="workspace-column">
        <header className="workspace-topbar">
          <button className="workspace-menu-toggle" aria-label="Open dashboard navigation" onClick={() => setMenuOpen(!menuOpen)}><Menu size={21} /></button>
          <div className="breadcrumb"><span>{isAdmin ? 'Administration' : 'Student portal'}</span><b>/</b><strong>{routeTitles[page]}</strong></div>
          <div className="workspace-top-actions"><button aria-label="Notifications" onClick={() => notify('There are no notifications in this preview.')}><Bell size={18} /></button><button type="button" aria-label="Sign out" title="Sign out" onClick={onLogout}><LogOut size={17} /></button></div>
        </header>
        <div className="workspace-content">{children}</div>
        <footer className="workspace-footer"><span>ACUSA Election · Ajayi Crowther University</span><span>Secure student election platform</span></footer>
      </div>
    </div>
  )
}

function AccessNotice({ role }) {
  return (
    <div className="access-notice">
      <span className="access-notice-icon"><LockKeyhole size={19} /></span>
      <span><b>{role} access verified</b><small>Your actions are limited to the permissions assigned to your account.</small></span>
      <span className="pill pill-neutral">Authenticated</span>
    </div>
  )
}

function StudentDashboard({ navigate }) {
  const { ballot, loading, error } = useCurrentStudentBallot()
  const [latestResult, setLatestResult] = useState(null)
  const [resultsError, setResultsError] = useState('')
  const electionTitle = ballot?.election?.title || '—'
  const votingStatus = loading
    ? 'Checking eligibility'
    : ballot?.alreadyVoted
      ? 'Ballot received'
      : ballot?.votingOpen && ballot.eligible
        ? 'Voting is open'
        : ballot?.election && !ballot.eligible
          ? 'Not eligible'
          : ballot?.election
            ? 'Voting not open'
            : 'No active election'

  useEffect(() => {
    let active = true
    apiRequest('/api/public/results')
      .then(({ results }) => {
        if (active) setLatestResult(results[0] || null)
      })
      .catch((requestError) => {
        if (active) setResultsError(requestError.message)
      })
    return () => { active = false }
  }, [])

  return (
    <div className="dashboard-page">
      <div className="dashboard-welcome">
        <div><span className="section-kicker">STUDENT PORTAL</span><h1>Your election dashboard</h1><p>Check your eligibility and vote securely when an election is open.</p></div>
        <a href="#/profile" className="button button-outline"><GraduationCap size={16} /> Student profile</a>
      </div>
      <AccessNotice role="Student" />
      <section className="dashboard-cards">
        <article className="metric-card"><span className="metric-label">Current election</span><span className="metric-icon blue"><Flag size={19} /></span><strong>{electionTitle}</strong><small>{ballot?.election ? `${new Date(ballot.election.startDate).toLocaleString()} – ${new Date(ballot.election.endDate).toLocaleString()}` : 'No active election'}</small></article>
        <article className="metric-card"><span className="metric-label">Voting status</span><span className="metric-icon gold"><Vote size={19} /></span><strong>{votingStatus}</strong><small>{ballot?.alreadyVoted ? 'Your selections remain private' : ballot?.eligible ? 'Eligibility confirmed for this election' : 'Eligibility is managed by ACUSA administrators'}</small></article>
        <a href="#/results" className="metric-card metric-card-link"><span className="metric-label">Official results</span><span className="metric-icon mint"><Award size={19} /></span><strong>{latestResult?.snapshot.title || '—'}</strong><small>{latestResult ? `Published ${new Date(latestResult.publishedAt).toLocaleDateString()}` : resultsError ? 'Results could not be loaded' : 'Published after the election'}</small></a>
      </section>
      {error && <div className="register-message message-error" role="alert">{error}</div>}
      {resultsError && <div className="register-message message-error" role="alert">{resultsError}</div>}
      <div className="dashboard-two-col">
        <section className="dashboard-panel election-panel">
          <div className="panel-heading"><div><span className="section-kicker">CURRENT ELECTION</span><h2>{ballot?.election?.title || 'Election information'}</h2></div><span className="pill pill-neutral">{ballot?.votingOpen ? 'Voting open' : ballot?.election ? 'Not open' : 'No election'}</span></div>
          <div className="panel-empty"><div className="empty-icon compact-empty"><Clock3 size={20} /></div><div><b>{ballot?.election ? ballot.election.description || 'Election information' : 'No active election'}</b><p>{ballot?.election ? `${new Date(ballot.election.startDate).toLocaleString()} – ${new Date(ballot.election.endDate).toLocaleString()}` : 'Official election information will appear here when an election is activated.'}</p></div></div>
          <a href="#/election" className="panel-link">Read the election guide <ArrowRight size={15} /></a>
        </section>
        <section className="dashboard-panel quick-panel">
          <div className="panel-heading"><div><span className="section-kicker">YOUR BALLOT</span><h2>{ballot?.alreadyVoted ? 'Vote recorded' : 'Cast your vote'}</h2></div><span className="panel-heading-icon"><Users size={18} /></span></div>
          <p>{ballot?.alreadyVoted ? 'A ballot was accepted for this election. Your candidate selections are not shown here.' : 'Your ballot is available only during the official voting window and only if you are eligible.'}</p>
          <button className="button button-navy panel-button" disabled={!ballot?.votingOpen || !ballot.eligible || ballot.alreadyVoted} onClick={() => navigate('/ballot')}>{ballot?.alreadyVoted ? 'Ballot received' : 'Open ballot'} <ArrowRight size={15} /></button>
        </section>
      </div>
      <div className="privacy-strip"><ShieldCheck size={17} /><span><b>Your privacy is important.</b> A voting status will never reveal which candidates you selected.</span></div>
    </div>
  )
}

function BallotPage({ selections, setSelections }) {
  const { ballot, loading, error } = useCurrentStudentBallot()
  const positions = ballot?.positions || EMPTY_BALLOT_POSITIONS
  const requiredPositions = positions.filter((position) => position.isMandatory)
  const completedRequired = requiredPositions.filter((position) => selections[position.id]).length
  const selectedCount = positions.filter((position) => selections[position.id]).length
  const canReview = selectedCount > 0 && completedRequired === requiredPositions.length

  useEffect(() => {
    if (!ballot) return
    setSelections((current) => {
      const validSelections = {}
      for (const position of positions) {
        const selectedCandidateId = current[position.id]
        if (position.candidates.some((candidate) => candidate.candidateId === selectedCandidateId)) {
          validSelections[position.id] = selectedCandidateId
        }
      }
      return Object.keys(validSelections).length === Object.keys(current).length ? current : validSelections
    })
  }, [ballot, positions, setSelections])

  return (
    <div className="dashboard-page">
      <div className="dashboard-welcome">
        <div><span className="section-kicker">CONFIDENTIAL BALLOT</span><h1>{ballot?.election?.title || 'Your ballot'}</h1><p>Choose candidates, review your selections, and submit once.</p></div>
        {ballot?.election && <span className="pill pill-neutral">{new Date(ballot.election.endDate).toLocaleString()} close</span>}
      </div>
      <AccessNotice role="Voting" />
      {loading ? <div className="table-empty"><Clock3 size={22} /><b>Loading ballot</b><span>Checking the election and your voting eligibility.</span></div>
        : error ? <div className="register-message message-error" role="alert">{error}</div>
          : !ballot?.election ? <div className="table-empty"><Flag size={22} /><b>No active election</b><span>There is no election open for voting.</span></div>
            : !ballot.eligible ? <div className="table-empty"><LockKeyhole size={22} /><b>You are not eligible to vote</b><span>Contact an ACUSA administrator if you believe this is incorrect.</span></div>
              : ballot.alreadyVoted ? <div className="table-empty"><CheckCircle2 size={22} /><b>Your ballot has been received</b><span>Your selections are confidential and cannot be viewed or changed.</span></div>
                : !ballot.votingOpen ? <div className="table-empty"><Clock3 size={22} /><b>Voting is not open</b><span>Voting opens {new Date(ballot.election.startDate).toLocaleString()} and closes {new Date(ballot.election.endDate).toLocaleString()}.</span></div>
                  : (
                    <>
                      <div className="ballot-progress">
                        <div><span className="section-kicker">BALLOT PROGRESS</span><b>{completedRequired} of {requiredPositions.length} required positions selected</b></div>
                        <div className="progress-track"><span style={{ width: `${requiredPositions.length ? (completedRequired / requiredPositions.length) * 100 : 100}%` }} /></div>
                      </div>
                      {!positions.length && <div className="table-empty"><Flag size={22} /><b>Ballot configuration unavailable</b><span>Contact an election administrator for assistance.</span></div>}
                      <div className="position-list">
                        {positions.map((position, index) => (
                          <section className="position-card" key={position.id}>
                            <div className="position-heading">
                              <span className="position-number">{String(index + 1).padStart(2, '0')}</span>
                              <div><span className="position-requirement">{position.isMandatory ? 'REQUIRED' : 'OPTIONAL'}</span><h2>{position.positionName}</h2><p>{position.description}</p></div>
                              {selections[position.id] ? <span className="position-complete"><CheckCircle2 size={16} /> Selected</span> : <span className="pill pill-neutral">Not selected</span>}
                            </div>
                            <div className="position-candidates">
                              {position.candidates.map((candidate) => {
                                const selected = selections[position.id] === candidate.candidateId
                                const initials = candidate.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
                                return (
                                  <article className={`ballot-candidate ${selected ? 'candidate-selected' : ''}`} key={candidate.candidateId}>
                                    <span className="candidate-avatar">{initials}</span>
                                    <div className="ballot-candidate-copy"><b>{candidate.fullName}</b><span>{candidate.department || 'Department not provided'} · {candidate.level || 'Level not provided'} level</span><details><summary>Read manifesto</summary><p>{candidate.manifesto || 'No manifesto provided.'}</p></details></div>
                                    <button className={`choose-candidate ${selected ? 'chosen' : ''}`} type="button" aria-pressed={selected} onClick={() => setSelections((current) => ({ ...current, [position.id]: selected ? '' : candidate.candidateId }))}>
                                      {selected ? <Check size={16} /> : 'Select'}
                                    </button>
                                  </article>
                                )
                              })}
                              {!position.candidates.length && <p className="admin-warning">No approved candidates are available for this position.</p>}
                            </div>
                          </section>
                        ))}
                      </div>
                      <div className="ballot-footer"><span>{selectedCount} position{selectedCount === 1 ? '' : 's'} selected</span><button className="button button-navy" type="button" disabled={!canReview} onClick={() => { window.location.hash = '/ballot/review' }}>Review selections <ArrowRight size={15} /></button></div>
                    </>
                  )}
    </div>
  )
}

function BallotReview({ selections }) {
  const { ballot, loading, error } = useCurrentStudentBallot()
  const positions = ballot?.positions || EMPTY_BALLOT_POSITIONS
  const selectedCandidates = positions.map((position) => ({
    position,
    candidate: position.candidates.find((candidate) => candidate.candidateId === selections[position.id]),
  })).filter((entry) => entry.candidate)
  const requiredPositions = positions.filter((position) => position.isMandatory)
  const allRequiredSelected = requiredPositions.every((position) => selections[position.id])
  const canContinue = selectedCandidates.length > 0 && allRequiredSelected

  return (
    <div className="dashboard-page">
      <div className="dashboard-welcome"><div><span className="section-kicker">BALLOT REVIEW</span><h1>Review your selections</h1><p>Check each position before submitting. Your vote can be submitted only once.</p></div><a className="button button-outline" href="#/ballot"><ArrowLeft size={15} /> Edit ballot</a></div>
      <AccessNotice role="Voting" />
      {loading ? <div className="table-empty"><Clock3 size={22} /><b>Loading ballot</b><span>Verifying the current election.</span></div>
        : error ? <div className="register-message message-error" role="alert">{error}</div>
          : ballot?.alreadyVoted ? <div className="table-empty"><CheckCircle2 size={22} /><b>Your ballot has already been received</b><span>Submitted choices cannot be viewed or changed.</span></div>
            : !ballot?.votingOpen || !ballot.eligible ? <div className="table-empty"><Flag size={22} /><b>Ballot is unavailable</b><span>Voting must be open and your account eligible before submitting.</span></div>
              : selectedCandidates.length ? (
                <>
                  {!allRequiredSelected && <div className="admin-warning"><CircleHelp size={17} /><span>Select one candidate for every required position before proceeding.</span></div>}
                  <div className="review-list">
                    {selectedCandidates.map(({ position, candidate }) => (
                      <article className="review-row" key={position.id}><div><span className="section-kicker">{position.positionName}</span><b>{candidate.fullName}</b><small>{candidate.department || 'Department not provided'} · {candidate.level || 'Level not provided'} level</small></div><a href="#/ballot">Change</a></article>
                    ))}
                    {positions.filter((position) => position.isMandatory && !selections[position.id]).map((position) => (
                      <article className="review-row review-missing" key={position.id}><div><span className="section-kicker">{position.positionName}</span><b>No selection yet</b><small>This position is required.</small></div><a href="#/ballot">Select candidate</a></article>
                    ))}
                  </div>
                  <div className="review-action"><p><ShieldCheck size={16} /> Your choices are shown only for this review and are not included in your participation record.</p><button className="button button-navy" type="button" disabled={!canContinue} onClick={() => { window.location.hash = '/ballot/confirmation' }}>Continue to final submission <ArrowRight size={15} /></button></div>
                </>
              ) : <div className="empty-state review-empty"><div className="empty-icon"><ListChecks size={24} /></div><h2>No selections to review</h2><p>Choose at least one candidate on the ballot before continuing.</p><a className="button button-navy" href="#/ballot">Choose candidates <ArrowRight size={15} /></a></div>}
    </div>
  )
}

function BallotConfirmation({ selections, setSelections, receipt, setReceipt }) {
  const { ballot, loading, error: ballotError } = useCurrentStudentBallot()
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const positions = ballot?.positions || EMPTY_BALLOT_POSITIONS
  const selectedCandidates = positions.map((position) => ({
    position,
    candidate: position.candidates.find((candidate) => candidate.candidateId === selections[position.id]),
  })).filter((entry) => entry.candidate)
  const requiredPositions = positions.filter((position) => position.isMandatory)
  const canSubmit = ballot?.votingOpen && ballot.eligible && !ballot.alreadyVoted
    && selectedCandidates.length > 0
    && requiredPositions.every((position) => selections[position.id])

  async function submitBallot() {
    if (!canSubmit || !ballot?.election) return
    setSubmitting(true)
    setSubmitError('')
    try {
      const result = await apiRequest('/api/student/ballot', {
        method: 'POST',
        body: {
          electionId: ballot.election.id,
          selections: selectedCandidates.map(({ position, candidate }) => ({
            positionId: position.id,
            candidateId: candidate.candidateId,
          })),
        },
      })
      setReceipt({ ...result.receipt, electionId: ballot.election.id, selectionsRecorded: result.selectionsRecorded })
      setSelections({})
    } catch (requestError) {
      setSubmitError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="dashboard-page">
      <div className="dashboard-welcome"><div><span className="section-kicker">FINAL VOTE CONFIRMATION</span><h1>Submit your ballot</h1><p>Submission is final. You will not be able to change your selections.</p></div></div>
      <AccessNotice role="Voting" />
      {receipt ? (
        <div className="confirmation-preview">
          <div className="confirmation-symbol"><CheckCircle2 size={28} /></div>
          <span className="section-kicker">BALLOT ACCEPTED</span>
          <h2>Your vote has been recorded.</h2>
          <p>Keep this anonymous receipt for your records. It confirms submission but does not reveal your selections.</p>
          <p className="receipt-code"><b>Receipt:</b> {receipt.anonymousReceiptId}</p>
          <p><b>Submitted:</b> {new Date(receipt.submittedAt).toLocaleString()} · {receipt.selectionsRecorded} selection{receipt.selectionsRecorded === 1 ? '' : 's'} recorded</p>
          <div className="confirmation-actions"><a className="button button-navy" href="#/student">Return to dashboard <ArrowRight size={15} /></a></div>
        </div>
      ) : loading ? <div className="table-empty"><Clock3 size={22} /><b>Verifying election status</b><span>Please wait before submitting.</span></div>
        : ballotError ? <div className="register-message message-error" role="alert">{ballotError}</div>
          : ballot?.alreadyVoted ? <div className="confirmation-preview"><div className="confirmation-symbol"><CheckCircle2 size={28} /></div><span className="section-kicker">BALLOT ALREADY RECEIVED</span><h2>Your ballot was recorded.</h2><p>To protect ballot privacy, submitted selections cannot be displayed or changed.</p></div>
            : !ballot?.votingOpen || !ballot.eligible ? <div className="table-empty"><LockKeyhole size={22} /><b>Ballot submission unavailable</b><span>Voting must be open and your account eligible.</span></div>
              : selectedCandidates.length ? (
                <>
                  {submitError && <div className="register-message message-error" role="alert">{submitError}</div>}
                  <div className="review-list">
                    {selectedCandidates.map(({ position, candidate }) => (
                      <article className="review-row" key={position.id}><div><span className="section-kicker">{position.positionName}</span><b>{candidate.fullName}</b><small>{candidate.department || 'Department not provided'} · {candidate.level || 'Level not provided'} level</small></div></article>
                    ))}
                  </div>
                  <div className="review-action"><p><ShieldCheck size={16} /> The confirmation receipt does not contain your candidate choices.</p><button className="button button-navy" type="button" disabled={!canSubmit || submitting} onClick={submitBallot}>{submitting ? 'Submitting ballot...' : 'Submit final ballot'} <CheckCircle2 size={16} /></button></div>
                </>
              ) : <div className="empty-state review-empty"><div className="empty-icon"><ListChecks size={24} /></div><h2>No selections to submit</h2><p>Return to the ballot and choose candidates before continuing.</p><a className="button button-navy" href="#/ballot">Return to ballot <ArrowRight size={15} /></a></div>}
    </div>
  )
}

function AdminDashboard({ navigate }) {
  return (
    <div className="dashboard-page">
      <div className="dashboard-welcome">
        <div><span className="section-kicker">ACUSA ELECTION ADMIN</span><h1>Election overview</h1><p>Manage election activity and monitor participation.</p></div>
        <button className="button button-navy" onClick={() => navigate('/admin/elections')}>Election management <ArrowRight size={15} /></button>
      </div>
      <AccessNotice role="Administrator" />
      <section className="dashboard-cards admin-metrics">
        <article className="metric-card"><span className="metric-label">Election status</span><span className="metric-icon blue"><Flag size={19} /></span><strong>—</strong><small>No election configured</small></article>
        <article className="metric-card"><span className="metric-label">Registered voters</span><span className="metric-icon gold"><Users size={19} /></span><strong>—</strong><small>Available after setup</small></article>
        <article className="metric-card"><span className="metric-label">Voter turnout</span><span className="metric-icon mint"><ArrowUpRight size={19} /></span><strong>—</strong><small>No participation data</small></article>
        <article className="metric-card"><span className="metric-label">Published results</span><span className="metric-icon lavender"><Award size={19} /></span><strong>—</strong><small>No results published</small></article>
      </section>
      <div className="dashboard-two-col">
        <section className="dashboard-panel">
          <div className="panel-heading"><div><span className="section-kicker">ELECTION SETUP</span><h2>Manage your election</h2></div><Settings size={19} className="muted-icon" /></div>
          <div className="admin-action-list">
            <a href="#/admin/elections"><span className="action-icon"><Flag size={17} /></span><span><b>Election details</b><small>Create and configure election dates</small></span><ArrowRight size={16} /></a>
            <a href="#/admin/candidates"><span className="action-icon gold-action"><Users size={17} /></span><span><b>Positions & candidates</b><small>Organize positions and candidate profiles</small></span><ArrowRight size={16} /></a>
            <a href="#/admin/registrations"><span className="action-icon"><UserCheck size={17} /></span><span><b>Registration requests</b><small>Review student account applications</small></span><ArrowRight size={16} /></a>
            <a href="#/admin/voters"><span className="action-icon green-action"><GraduationCap size={17} /></span><span><b>Eligible students</b><small>Manage voter eligibility records</small></span><ArrowRight size={16} /></a>
          </div>
        </section>
        <section className="dashboard-panel">
          <div className="panel-heading"><div><span className="section-kicker">TRANSPARENCY</span><h2>Election integrity</h2></div><ShieldCheck size={19} className="muted-icon" /></div>
          <div className="integrity-note"><span className="integrity-icon"><LockKeyhole size={18} /></span><div><b>Ballots are confidential</b><p>Administrative tools are designed to track participation without exposing individual ballot choices.</p></div></div>
          <div className="integrity-note"><span className="integrity-icon audit-icon"><ClipboardList size={18} /></span><div><b>Actions are auditable</b><p>Important election administration actions will be recorded for review.</p></div></div>
          <button className="panel-link button-reset" onClick={() => navigate('/admin/audit')}>View audit log <ArrowRight size={15} /></button>
        </section>
      </div>
      <div className="admin-warning"><CircleHelp size={17} /><span><b>Election setup:</b> Configure a draft, approve candidates, and assign eligible voters before activation. After an election closes, review and publish its verified tally from Results.</span></div>
    </div>
  )
}

function RegistrationReview() {
  const [requests, setRequests] = useState([])
  const [filter, setFilter] = useState('pending')
  const [loadedFilter, setLoadedFilter] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busyId, setBusyId] = useState('')

  useEffect(() => {
    let active = true
    apiRequest(`/api/admin/registration-requests?status=${filter}`)
      .then(({ requests: rows }) => {
        if (active) {
          setRequests(rows)
          setError('')
          setLoadedFilter(filter)
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message)
          setLoadedFilter(filter)
        }
      })
    return () => { active = false }
  }, [filter])

  async function updateRequest(id, decision) {
    setBusyId(id)
    setError('')
    setMessage('')
    try {
      const { request } = await apiRequest(`/api/admin/registration-requests/${id}/review`, {
        method: 'POST',
        body: { decision },
      })
      setRequests((current) => current.map((entry) => entry.id === id ? request : entry))
      setMessage(`Registration request ${decision}. The student account is ${decision === 'approved' ? 'active' : 'disabled'}.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId('')
    }
  }

  const loading = loadedFilter !== filter
  const requestSummary = `${requests.length} ${filter === 'all' ? 'requests' : filter}`
  return (
    <div className="dashboard-page management-page">
      <div className="dashboard-welcome"><div><span className="section-kicker">ACCOUNT VERIFICATION</span><h1>Registration requests</h1><p>Review student account requests before activation. Election eligibility remains a separate decision.</p></div><span className="pill pill-neutral">{requestSummary}</span></div>
      <section className="management-panel">
        <div className="management-toolbar">
          <div><h2>Student account requests</h2><p>Verify submitted details against official university records before approval.</p></div>
          <label className="select-button filter-select"><span className="sr-only">Filter requests</span><select value={filter} onChange={(event) => { setError(''); setFilter(event.target.value) }}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All requests</option></select><ChevronDown size={16} /></label>
        </div>
        {error && <div className="register-message message-error" role="alert">{error}</div>}
        {message && <div className="register-message message-success" role="status">{message}</div>}
        {loading ? (
          <div className="table-empty"><Clock3 size={22} /><b>Loading registration requests</b><span>Contacting the ACUSA API.</span></div>
        ) : requests.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Student applicant</th><th>Matriculation</th><th>Department / level</th><th>Submitted</th><th>Status</th><th>Review</th></tr></thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request.id}>
                    <td><span className="table-person"><span className="avatar">{request.firstName[0]}{request.lastName[0]}</span><span><b>{request.firstName} {request.lastName}</b><small>{request.email}</small></span></span></td>
                    <td>{request.matricNumber}</td>
                    <td>{request.department}<small className="table-subline">{request.level} level</small></td>
                    <td><time dateTime={request.submittedAt}>{new Date(request.submittedAt).toLocaleString()}</time></td>
                    <td><span className={`request-status status-${request.status}`}>{request.status}</span></td>
                    <td>{request.status === 'pending' ? <div className="table-actions"><button className="review-approve" type="button" disabled={busyId === request.id} onClick={() => updateRequest(request.id, 'approved')}><CircleCheck size={15} /> Approve</button><button className="review-reject" type="button" disabled={busyId === request.id} onClick={() => updateRequest(request.id, 'rejected')}><CircleX size={15} /> Reject</button></div> : <span className="review-complete">Reviewed</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="table-empty"><UserCheck size={22} /><b>No {filter === 'all' ? '' : filter} requests</b><span>Student requests from the live database will appear here.</span></div>}
      </section>
      <div className="admin-warning"><ShieldCheck size={17} /><span><b>Verification policy:</b> account approval confirms the student account only. Administrators must separately assign eligibility for each election.</span></div>
    </div>
  )
}

function dateTimeInputValue(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function ElectionManagement() {
  const [elections, setElections] = useState([])
  const [refreshKey, setRefreshKey] = useState(0)
  const [loadedKey, setLoadedKey] = useState(-1)
  const [editingId, setEditingId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({ title: '', description: '', startDate: '', endDate: '' })

  useEffect(() => {
    let active = true
    apiRequest('/api/admin/elections')
      .then(({ elections: records }) => {
        if (active) {
          setElections(records)
          setError('')
          setLoadedKey(refreshKey)
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message)
          setLoadedKey(refreshKey)
        }
      })
    return () => { active = false }
  }, [refreshKey])

  function changeField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  async function saveElection(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const body = {
        title: form.title,
        description: form.description,
        startDate: new Date(form.startDate).toISOString(),
        endDate: new Date(form.endDate).toISOString(),
      }
      await apiRequest(editingId ? `/api/admin/elections/${editingId}` : '/api/admin/elections', {
        method: editingId ? 'PATCH' : 'POST',
        body,
      })
      setMessage(editingId ? 'Election draft updated.' : 'Election draft created.')
      setForm({ title: '', description: '', startDate: '', endDate: '' })
      setEditingId('')
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function changeStatus(election, status) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await apiRequest(`/api/admin/elections/${election.id}/status`, { method: 'POST', body: { status } })
      setMessage(`Election ${status}.`)
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  function editElection(election) {
    setEditingId(election.id)
    setForm({
      title: election.title,
      description: election.description || '',
      startDate: dateTimeInputValue(election.startDate),
      endDate: dateTimeInputValue(election.endDate),
    })
  }

  const loading = loadedKey !== refreshKey
  return (
    <div className="dashboard-page management-page">
      <div className="dashboard-welcome"><div><span className="section-kicker">ADMINISTRATION</span><h1>Election management</h1><p>Create a draft, configure positions and candidates, assign eligible voters, then activate it.</p></div><span className="pill pill-neutral">{elections.length} election{elections.length === 1 ? '' : 's'}</span></div>
      {error && <div className="register-message message-error" role="alert">{error}</div>}
      {message && <div className="register-message message-success" role="status">{message}</div>}
      <div className="management-layout">
        <section className="management-panel">
          <div className="management-toolbar"><div><h2>{editingId ? 'Edit election draft' : 'Create an election'}</h2><p>Dates are entered in your local timezone and stored in UTC.</p></div><span className="panel-heading-icon"><CalendarDays size={18} /></span></div>
          <form className="management-form" onSubmit={saveElection}>
            <label>Election title<input name="title" required maxLength="120" value={form.title} onChange={changeField} placeholder="e.g. ACUSA Student Association Election" /></label>
            <label>Description<textarea name="description" rows="3" maxLength="1000" value={form.description} onChange={changeField} placeholder="Provide official information for students." /></label>
            <div className="form-grid-two"><label>Voting opens<input name="startDate" type="datetime-local" required value={form.startDate} onChange={changeField} /></label><label>Voting closes<input name="endDate" type="datetime-local" required value={form.endDate} onChange={changeField} /></label></div>
            <div className="form-grid-two"><button type="submit" className="button button-navy" disabled={busy}><Plus size={16} /> {busy ? 'Saving...' : editingId ? 'Save draft changes' : 'Save election draft'}</button>{editingId && <button type="button" className="button button-outline" onClick={() => { setEditingId(''); setForm({ title: '', description: '', startDate: '', endDate: '' }) }}>Cancel edit</button>}</div>
          </form>
        </section>
        <section className="management-panel">
          <div className="management-toolbar"><div><h2>Election records</h2><p>Activation requires positions with approved candidates and at least one eligible voter.</p></div></div>
          {loading ? <div className="table-empty"><Clock3 size={22} /><b>Loading elections</b><span>Contacting the ACUSA API.</span></div> : elections.length ? (
            <div className="preview-record-list">
              {elections.map((election) => {
                const nextStatus = election.status === 'draft' ? 'active' : election.status === 'active' ? 'closed' : election.status === 'closed' ? 'archived' : ''
                return (
                  <article key={election.id}>
                    <span className={`request-status status-${election.status}`}>{election.status}</span>
                    <div><b>{election.title}</b><small>{election.positionCount} positions · {election.approvedCandidateCount} approved candidates · {election.eligibleVoterCount} eligible voters</small><small>{new Date(election.startDate).toLocaleString()} – {new Date(election.endDate).toLocaleString()}</small></div>
                    {election.status === 'draft' && <button type="button" className="review-approve" onClick={() => editElection(election)}>Edit</button>}
                    {nextStatus && <button type="button" className="review-reject" disabled={busy} onClick={() => changeStatus(election, nextStatus)}>{nextStatus === 'active' ? 'Activate' : nextStatus === 'closed' ? 'Close' : 'Archive'}</button>}
                  </article>
                )
              })}
            </div>
          ) : <div className="table-empty"><Flag size={22} /><b>No elections yet</b><span>Create an election draft to begin.</span></div>}
        </section>
      </div>
    </div>
  )
}

function CandidateManagement() {
  const [elections, setElections] = useState([])
  const [selectedElectionId, setSelectedElectionId] = useState('')
  const [positions, setPositions] = useState([])
  const [candidates, setCandidates] = useState([])
  const [tab, setTab] = useState('positions')
  const [refreshKey, setRefreshKey] = useState(0)
  const [loadedFor, setLoadedFor] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [positionForm, setPositionForm] = useState({ positionName: '', description: '', isMandatory: true })
  const [candidateForm, setCandidateForm] = useState({ fullName: '', positionId: '', department: '', level: '', photographUrl: '', manifesto: '' })

  useEffect(() => {
    let active = true
    apiRequest('/api/admin/elections')
      .then(({ elections: records }) => {
        if (active) {
          const drafts = records.filter((election) => election.status === 'draft')
          setElections(drafts)
          setSelectedElectionId((current) => current && drafts.some((election) => election.id === current) ? current : drafts[0]?.id || '')
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedElectionId) return undefined
    let active = true
    const key = `${selectedElectionId}:${refreshKey}`
    Promise.all([
      apiRequest(`/api/admin/elections/${selectedElectionId}/positions`),
      apiRequest(`/api/admin/elections/${selectedElectionId}/candidates`),
    ])
      .then(([positionResult, candidateResult]) => {
        if (active) {
          setPositions(positionResult.positions)
          setCandidates(candidateResult.candidates)
          setError('')
          setLoadedFor(key)
          setCandidateForm((current) => ({
            ...current,
            positionId: positionResult.positions.some((position) => position.id === current.positionId)
              ? current.positionId
              : positionResult.positions[0]?.id || '',
          }))
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message)
          setLoadedFor(key)
        }
      })
    return () => { active = false }
  }, [selectedElectionId, refreshKey])

  async function submitPosition(event) {
    event.preventDefault()
    if (!selectedElectionId) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await apiRequest(`/api/admin/elections/${selectedElectionId}/positions`, { method: 'POST', body: positionForm })
      setPositionForm({ positionName: '', description: '', isMandatory: true })
      setMessage('Position added to the election draft.')
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function submitCandidate(event) {
    event.preventDefault()
    if (!selectedElectionId) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await apiRequest(`/api/admin/elections/${selectedElectionId}/candidates`, { method: 'POST', body: candidateForm })
      setCandidateForm((current) => ({ ...current, fullName: '', department: '', level: '', photographUrl: '', manifesto: '' }))
      setMessage('Candidate submitted and marked pending review.')
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function reviewCandidate(candidateId, decision) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await apiRequest(`/api/admin/candidates/${candidateId}/review`, { method: 'POST', body: { decision } })
      setMessage(`Candidate ${decision}.`)
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function deletePosition(positionId) {
    if (!window.confirm('Delete this position and its draft candidate records?')) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await apiRequest(`/api/admin/positions/${positionId}`, { method: 'DELETE' })
      setMessage('Position deleted from the draft.')
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const loading = Boolean(selectedElectionId && loadedFor !== `${selectedElectionId}:${refreshKey}`)
  return (
    <div className="dashboard-page management-page">
      <div className="dashboard-welcome"><div><span className="section-kicker">ELECTION CONFIGURATION</span><h1>Positions & candidates</h1><p>Configure draft positions, submit candidate profiles, and review each candidate before activation.</p></div><span className="pill pill-neutral">{elections.length} draft election{elections.length === 1 ? '' : 's'}</span></div>
      {error && <div className="register-message message-error" role="alert">{error}</div>}
      {message && <div className="register-message message-success" role="status">{message}</div>}
      <section className="management-panel">
        <div className="management-toolbar"><div><h2>Choose an election</h2><p>Only draft elections can be configured.</p></div><label className="select-button filter-select"><span className="sr-only">Choose election</span><select value={selectedElectionId} onChange={(event) => { setSelectedElectionId(event.target.value); setLoadedFor(''); setPositions([]); setCandidates([]); setError('') }}><option value="">Select an election</option>{elections.map((election) => <option key={election.id} value={election.id}>{election.title} · {election.status}</option>)}</select><ChevronDown size={16} /></label></div>
        {!selectedElectionId && <div className="table-empty"><Flag size={22} /><b>No draft election available</b><span>Create an election draft before adding positions or candidates.</span></div>}
      </section>
      {selectedElectionId && (
        <>
          <div className="management-tabs" role="tablist" aria-label="Manage positions or candidates">
            <button type="button" role="tab" aria-selected={tab === 'positions'} className={tab === 'positions' ? 'tab-active' : ''} onClick={() => setTab('positions')}>Positions</button>
            <button type="button" role="tab" aria-selected={tab === 'candidates'} className={tab === 'candidates' ? 'tab-active' : ''} onClick={() => setTab('candidates')}>Candidates</button>
          </div>
          <div className="management-layout">
            <section className="management-panel">
              <div className="management-toolbar"><div><h2>{tab === 'positions' ? 'Add an elective position' : 'Add a candidate'}</h2><p>{tab === 'positions' ? 'Set whether voters must select for this position.' : 'New candidate submissions require administrator approval.'}</p></div><span className="panel-heading-icon"><Plus size={18} /></span></div>
              {tab === 'positions' ? (
                <form className="management-form" onSubmit={submitPosition}>
                  <label>Position name<input required maxLength="100" value={positionForm.positionName} onChange={(event) => setPositionForm({ ...positionForm, positionName: event.target.value })} placeholder="e.g. Welfare Director" /></label>
                  <label>Description<textarea rows="3" maxLength="500" value={positionForm.description} onChange={(event) => setPositionForm({ ...positionForm, description: event.target.value })} placeholder="Describe this role for students." /></label>
                  <label className="checkbox-field"><input type="checkbox" checked={positionForm.isMandatory} onChange={(event) => setPositionForm({ ...positionForm, isMandatory: event.target.checked })} /> Require a selection for this position</label>
                  <button type="submit" className="button button-navy" disabled={busy}><Plus size={16} /> Add position</button>
                </form>
              ) : (
                <form className="management-form" onSubmit={submitCandidate}>
                  <label>Candidate full name<input required maxLength="160" value={candidateForm.fullName} onChange={(event) => setCandidateForm({ ...candidateForm, fullName: event.target.value })} placeholder="Full name" /></label>
                  <label>Position<select required value={candidateForm.positionId} onChange={(event) => setCandidateForm({ ...candidateForm, positionId: event.target.value })}><option value="" disabled>Select a position</option>{positions.map((position) => <option key={position.id} value={position.id}>{position.positionName}</option>)}</select></label>
                  <div className="form-grid-two"><label>Department<input maxLength="120" value={candidateForm.department} onChange={(event) => setCandidateForm({ ...candidateForm, department: event.target.value })} placeholder="Department" /></label><label>Level<input maxLength="20" value={candidateForm.level} onChange={(event) => setCandidateForm({ ...candidateForm, level: event.target.value })} placeholder="e.g. 300" /></label></div>
                  <label>Photograph URL (optional)<input type="url" value={candidateForm.photographUrl} onChange={(event) => setCandidateForm({ ...candidateForm, photographUrl: event.target.value })} placeholder="https://..." /></label>
                  <label>Manifesto<textarea required rows="4" maxLength="4000" value={candidateForm.manifesto} onChange={(event) => setCandidateForm({ ...candidateForm, manifesto: event.target.value })} placeholder="Candidate's statement and priorities." /></label>
                  <button type="submit" className="button button-navy" disabled={busy || positions.length === 0}><Plus size={16} /> Add candidate for review</button>
                </form>
              )}
            </section>
            <section className="management-panel">
              <div className="management-toolbar"><div><h2>{tab === 'positions' ? 'Election positions' : 'Candidate applications'}</h2><p>{tab === 'positions' ? 'Remove draft positions that are no longer needed.' : 'Only approved candidates are available after activation.'}</p></div></div>
              {loading ? <div className="table-empty"><Clock3 size={22} /><b>Loading election records</b><span>Contacting the ACUSA API.</span></div> : tab === 'positions' ? (
                positions.length ? <div className="preview-record-list">{positions.map((position) => <article key={position.id}><span className="position-number">{String(position.displayOrder).padStart(2, '0')}</span><div><b>{position.positionName}</b><small>{position.approvedCandidateCount} approved candidates · {position.isMandatory ? 'Required' : 'Optional'}</small></div><button type="button" className="button button-outline" disabled={busy} onClick={() => deletePosition(position.id)}>Delete</button></article>)}</div> : <div className="table-empty"><Flag size={22} /><b>No positions yet</b><span>Add positions to define what students will vote for.</span></div>
              ) : candidates.length ? (
                <div className="preview-record-list">{candidates.map((candidate) => <article key={candidate.id}><span className="candidate-avatar small-candidate-avatar">{candidate.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span><div><b>{candidate.fullName}</b><small>{candidate.positionName} · {candidate.department || 'Department not provided'} · {candidate.level || 'Level not provided'}</small></div><span className={`request-status status-${candidate.approvalStatus}`}>{candidate.approvalStatus}</span>{candidate.approvalStatus === 'pending' && <div className="table-actions"><button type="button" className="review-approve" disabled={busy} onClick={() => reviewCandidate(candidate.id, 'approved')}>Approve</button><button type="button" className="review-reject" disabled={busy} onClick={() => reviewCandidate(candidate.id, 'rejected')}>Reject</button></div>}</article>)}</div>
              ) : <div className="table-empty"><Users size={22} /><b>No candidate applications yet</b><span>Candidate profiles for this election will appear here.</span></div>}
            </section>
          </div>
        </>
      )}
    </div>
  )
}

function VoterManagement() {
  const [elections, setElections] = useState([])
  const [selectedElectionId, setSelectedElectionId] = useState('')
  const [voters, setVoters] = useState([])
  const [selectedMatricNumbers, setSelectedMatricNumbers] = useState([])
  const [query, setQuery] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [loadedFor, setLoadedFor] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('/api/admin/elections')
      .then(({ elections: records }) => {
        if (active) {
          const drafts = records.filter((election) => election.status === 'draft')
          setElections(drafts)
          setSelectedElectionId((current) => current && drafts.some((election) => election.id === current) ? current : drafts[0]?.id || '')
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedElectionId) return undefined
    let active = true
    const key = `${selectedElectionId}:${appliedQuery}:${refreshKey}`
    apiRequest(`/api/admin/elections/${selectedElectionId}/voters${appliedQuery ? `?q=${encodeURIComponent(appliedQuery)}` : ''}`)
      .then(({ voters: records }) => {
        if (active) {
          setVoters(records)
          setSelectedMatricNumbers([])
          setLoadedFor(key)
          setError('')
        }
      })
      .catch((requestError) => {
        if (active) {
          setVoters([])
          setSelectedMatricNumbers([])
          setLoadedFor(key)
          setError(requestError.message)
        }
      })
    return () => { active = false }
  }, [selectedElectionId, appliedQuery, refreshKey])

  function toggleVoter(matricNumber) {
    setSelectedMatricNumbers((current) => current.includes(matricNumber)
      ? current.filter((value) => value !== matricNumber)
      : current.length < 50 ? [...current, matricNumber] : current)
  }

  async function updateEligibility(eligibilityStatus) {
    if (!selectedElectionId || selectedMatricNumbers.length === 0) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { updated } = await apiRequest(`/api/admin/elections/${selectedElectionId}/voters`, {
        method: 'POST',
        body: { matricNumbers: selectedMatricNumbers, eligibilityStatus },
      })
      setMessage(`${updated} student account${updated === 1 ? '' : 's'} marked ${eligibilityStatus}.`)
      setSelectedMatricNumbers([])
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const loadedKey = `${selectedElectionId}:${appliedQuery}:${refreshKey}`
  const loading = Boolean(selectedElectionId && loadedFor !== loadedKey)
  return (
    <div className="dashboard-page management-page">
      <div className="dashboard-welcome"><div><span className="section-kicker">STUDENT ELIGIBILITY</span><h1>Voter management</h1><p>Review approved student accounts and manage election-specific eligibility.</p></div><span className="pill pill-neutral">{voters.length} student{voters.length === 1 ? '' : 's'} shown</span></div>
      {error && <div className="register-message message-error" role="alert">{error}</div>}
      {message && <div className="register-message message-success" role="status">{message}</div>}
      <section className="management-panel">
        <div className="management-toolbar"><div><h2>Election eligibility</h2><p>Only approved active student accounts are listed. Eligibility is managed separately for each draft election.</p></div><label className="select-button filter-select"><span className="sr-only">Choose election</span><select value={selectedElectionId} onChange={(event) => { setSelectedElectionId(event.target.value); setVoters([]); setSelectedMatricNumbers([]); setLoadedFor(''); setError('') }}><option value="">Select a draft election</option>{elections.map((election) => <option key={election.id} value={election.id}>{election.title}</option>)}</select><ChevronDown size={16} /></label></div>
        {!selectedElectionId ? <div className="table-empty"><Flag size={22} /><b>No draft election available</b><span>Create an election draft before managing voter eligibility.</span></div> : (
          <>
            <form className="management-toolbar" onSubmit={(event) => { event.preventDefault(); setAppliedQuery(query.trim()); setSelectedMatricNumbers([]); setLoadedFor('') }}>
              <label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or matric number" aria-label="Search approved students" /></label>
              <button type="submit" className="button button-outline">Search</button>
              <span className="pill pill-neutral">{selectedMatricNumbers.length}/50 selected</span>
              <button type="button" className="button button-navy" disabled={busy || selectedMatricNumbers.length === 0} onClick={() => updateEligibility('eligible')}>Mark eligible</button>
              <button type="button" className="button button-outline" disabled={busy || selectedMatricNumbers.length === 0} onClick={() => updateEligibility('ineligible')}>Mark ineligible</button>
            </form>
            {loading ? <div className="table-empty"><Clock3 size={22} /><b>Loading approved students</b><span>Contacting the ACUSA API.</span></div> : voters.length ? (
              <div className="table-scroll"><table className="data-table"><thead><tr><th>Select</th><th>Student</th><th>Matriculation number</th><th>Department</th><th>Level</th><th>Eligibility</th></tr></thead><tbody>{voters.map((voter) => <tr key={voter.userId}><td><input type="checkbox" aria-label={`Select ${voter.firstName} ${voter.lastName}`} checked={selectedMatricNumbers.includes(voter.matricNumber)} disabled={!selectedMatricNumbers.includes(voter.matricNumber) && selectedMatricNumbers.length >= 50} onChange={() => toggleVoter(voter.matricNumber)} /></td><td>{voter.firstName} {voter.lastName}</td><td>{voter.matricNumber}</td><td>{voter.department}</td><td>{voter.level}</td><td><span className={`request-status ${voter.eligibilityStatus === 'eligible' ? 'status-approved' : 'status-rejected'}`}>{voter.eligibilityStatus}</span></td></tr>)}</tbody></table></div>
            ) : <div className="table-empty"><GraduationCap size={23} /><b>No approved student accounts found</b><span>Approve student registrations first, or adjust the search.</span></div>}
          </>
        )}
      </section>
      <div className="privacy-strip"><ShieldCheck size={17} /><span>Only full administrators can manage eligibility. This screen does not expose ballot choices.</span></div>
    </div>
  )
}

function ResultsPage() {
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('/api/public/results')
      .then(({ results: records }) => {
        if (active) setResults(records)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  return (
    <div className="dashboard-page management-page">
      <div className="dashboard-welcome"><div><span className="section-kicker">OFFICIAL ELECTION RESULTS</span><h1>Election results</h1><p>Verified results appear here after voting closes and an administrator publishes the tally.</p></div><span className="pill pill-neutral">{results.length} published</span></div>
      <AccessNotice role="Student" />
      {error && <div className="register-message message-error" role="alert">{error}</div>}
      {loading ? <div className="table-empty"><Clock3 size={22} /><b>Loading published results</b><span>Contacting the ACUSA API.</span></div> : results.length ? (
        <div className="published-results-list">{results.map((result) => <TallyResult key={result.snapshot.electionId} snapshot={result.snapshot} publishedAt={result.publishedAt} tallyHash={result.tallyHash} />)}</div>
      ) : <div className="empty-state results-empty"><div className="empty-icon"><Award size={25} /></div><h2>No official results yet</h2><p>Results remain hidden until voting closes and an administrator publishes the verified tally.</p></div>}
    </div>
  )
}

function TallyResult({ snapshot, publishedAt, tallyHash }) {
  const metrics = [
    ['Eligible voters', snapshot.summary.eligibleVoters],
    ['Participating voters', snapshot.summary.participatingVoters],
    ['Voter turnout', `${snapshot.summary.turnoutPercent.toFixed(1)}%`],
    ['Valid ballots', snapshot.summary.validBallots],
  ]
  return (
    <article className="published-result">
      <div className="management-toolbar"><div><h2>{snapshot.title}</h2><p>Published {publishedAt ? new Date(publishedAt).toLocaleString() : '—'}</p></div><span className="request-status status-approved">Official</span></div>
      <div className="results-summary-grid">{metrics.map(([label, value]) => <article className="metric-card" key={label}><span className="metric-label">{label}</span><strong>{value}</strong></article>)}</div>
      {snapshot.positions.map((position) => {
        const topVotes = Math.max(...position.candidates.map((candidate) => candidate.voteCount))
        const leaders = position.candidates.filter((candidate) => candidate.voteCount === topVotes && topVotes > 0)
        return (
          <section className="published-position" key={position.positionId}>
            <div className="management-toolbar"><div><h3>{position.positionName}</h3><p>{position.validVotes} valid vote{position.validVotes === 1 ? '' : 's'}</p></div></div>
            <div className="table-scroll"><table className="data-table"><thead><tr><th>Candidate</th><th>Votes</th><th>Share</th><th>Outcome</th></tr></thead><tbody>
              {position.candidates.map((candidate) => {
                const isLeader = leaders.some((leader) => leader.candidateId === candidate.candidateId)
                return <tr key={candidate.candidateId}><td>{candidate.candidateName}</td><td>{candidate.voteCount}</td><td>{position.validVotes ? `${((candidate.voteCount / position.validVotes) * 100).toFixed(1)}%` : '0.0%'}</td><td>{isLeader ? <span className="request-status status-approved">{leaders.length === 1 ? 'Winner' : 'Tied lead'}</span> : '—'}</td></tr>
              })}
            </tbody></table></div>
          </section>
        )
      })}
      <p className="results-integrity-hash">Tally SHA-256: <code>{tallyHash}</code></p>
    </article>
  )
}

function AdminResultsPage() {
  const [elections, setElections] = useState([])
  const [selectedElectionId, setSelectedElectionId] = useState('')
  const [result, setResult] = useState(null)
  const [loadedFor, setLoadedFor] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('/api/admin/elections')
      .then(({ elections: records }) => {
        if (!active) return
        const closedElections = records.filter((election) => election.status === 'closed' || election.status === 'archived')
        setElections(closedElections)
        setSelectedElectionId((current) => current && closedElections.some((election) => election.id === current)
          ? current
          : closedElections[0]?.id || '')
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedElectionId) return undefined
    let active = true
    apiRequest(`/api/admin/elections/${selectedElectionId}/results`)
      .then((record) => {
        if (active) {
          setResult(record)
          setLoadedFor(selectedElectionId)
          setError('')
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message)
          setLoadedFor(selectedElectionId)
        }
      })
    return () => { active = false }
  }, [selectedElectionId])

  async function publishResults() {
    const election = elections.find((record) => record.id === selectedElectionId)
    if (!election || !window.confirm(`Publish the verified results for "${election.title}"? This cannot be undone.`)) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const published = await apiRequest(`/api/admin/elections/${selectedElectionId}/results/publish`, {
        method: 'POST',
        body: {},
      })
      setResult({ ...published, election })
      setMessage('Official results published successfully.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const selectedElection = elections.find((election) => election.id === selectedElectionId)
  const loading = Boolean(selectedElectionId && loadedFor !== selectedElectionId)
  return (
    <div className="dashboard-page management-page">
      <div className="dashboard-welcome"><div><span className="section-kicker">TALLY & PUBLICATION</span><h1>Results management</h1><p>Review backend-calculated totals and publish official results after voting closes.</p></div><span className={`pill ${result?.published ? 'pill-success' : 'pill-neutral'}`}>{result?.published ? 'Published' : 'Review required'}</span></div>
      <AccessNotice role="Administrator" />
      <div className="admin-warning"><ShieldCheck size={17} /><span>Vote totals must be calculated from valid submitted ballots by the backend. This interface does not accept or edit totals.</span></div>
      {error && <div className="register-message message-error" role="alert">{error}</div>}
      {message && <div className="register-message message-success" role="status">{message}</div>}
      <section className="management-panel">
        <div className="management-toolbar"><div><h2>Choose a closed election</h2><p>Published results are locked; unpublished tallies can be reviewed below.</p></div><label className="select-button filter-select"><span className="sr-only">Choose closed election</span><select value={selectedElectionId} onChange={(event) => { setSelectedElectionId(event.target.value); setResult(null); setError(''); setMessage('') }}><option value="">Select an election</option>{elections.map((election) => <option key={election.id} value={election.id}>{election.title} · {election.status}</option>)}</select><ChevronDown size={16} /></label></div>
        {!selectedElectionId ? <div className="table-empty"><Award size={23} /><b>No closed elections</b><span>Close an election before reviewing or publishing its results.</span></div> : loading ? <div className="table-empty"><Clock3 size={22} /><b>Calculating verified tally</b><span>Checking ballots and participation records.</span></div> : result?.snapshot ? (
          <>
            <div className="management-toolbar"><div><h2>{result.election?.title || selectedElection?.title}</h2><p>{result.published ? `Published ${new Date(result.publishedAt).toLocaleString()}` : 'Preview only · not visible to students'}</p></div><button className="button button-navy" type="button" disabled={busy || result.published} onClick={publishResults}>{busy ? 'Publishing…' : result.published ? 'Results published' : 'Publish official results'}</button></div>
            <TallyResult snapshot={result.snapshot} publishedAt={result.publishedAt} tallyHash={result.tallyHash} />
          </>
        ) : <div className="table-empty"><Award size={23} /><b>Tally unavailable</b><span>Choose a closed election to calculate its results.</span></div>}
      </section>
    </div>
  )
}

function ProfilePage() {
  return (
    <div className="dashboard-page management-page">
      <div className="dashboard-welcome"><div><span className="section-kicker">STUDENT ACCOUNT</span><h1>My profile</h1><p>Review account details and election participation without exposing ballot choices.</p></div></div>
      <AccessNotice role="Student" />
      <section className="profile-summary-card"><span className="profile-avatar"><GraduationCap size={27} /></span><div><span className="section-kicker">STUDENT PROFILE</span><h2>Sign in to view your profile</h2><p>Personal and voting participation details are available only to the authenticated student.</p></div><a href="#/login" className="button button-navy">Student login <ArrowRight size={15} /></a></section>
      <div className="privacy-strip"><ShieldCheck size={17} /><span>Your profile will show whether you participated, never your candidate selections.</span></div>
    </div>
  )
}

function AdminSettings() {
  return (
    <div className="dashboard-page management-page">
      <div className="dashboard-welcome"><div><span className="section-kicker">ADMINISTRATION</span><h1>Admin settings</h1><p>Manage administrator access and account security.</p></div></div>
      <AccessNotice role="Administrator" />
      <div className="dashboard-two-col">
        <section className="management-panel"><span className="section-kicker">ADMINISTRATOR ACCOUNTS</span><h2>Manage access</h2><p>Additional administrator accounts and permission levels will be managed through verified admin workflows.</p><div className="setting-status"><LockKeyhole size={17} /><span>First administrator bootstrap is complete. Additional accounts are not configurable yet.</span></div></section>
        <section className="management-panel"><span className="section-kicker">SECURITY</span><h2>Account protection</h2><ul className="settings-list"><li><CheckCircle2 size={16} /> Role-based access control</li><li><CheckCircle2 size={16} /> Session expiry and secure logout</li><li><CheckCircle2 size={16} /> Audited administrative actions</li></ul><p className="settings-caption">These protections will be enforced by the API, not just by this interface.</p></section>
      </div>
    </div>
  )
}

function AuditLogPage() {
  const [audit, setAudit] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('/api/admin/audit-logs')
      .then((result) => {
        if (active) setAudit(result)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const integrity = audit?.integrity
  const integrityLabel = integrity?.complete
    ? integrity.valid ? 'Integrity verified' : 'Integrity mismatch'
    : 'Verification incomplete'
  return (
    <div className="dashboard-page management-page">
      <div className="dashboard-welcome"><div><span className="section-kicker">ACCOUNTABILITY</span><h1>Audit log</h1><p>Review administrative actions recorded by the election system.</p></div><span className="pill pill-neutral">{audit?.integrity.totalEntries || 0} entries</span></div>
      <AccessNotice role="Administrator" />
      {error && <div className="register-message message-error" role="alert">{error}</div>}
      {integrity && <div className={`audit-integrity ${integrity.valid === false ? 'integrity-failed' : integrity.valid === true ? 'integrity-passed' : ''}`} role="status">{integrity.valid === false ? <CircleX size={17} /> : integrity.valid === true ? <CircleCheck size={17} /> : <Clock3 size={17} />}<div><b>{integrityLabel}</b><span>Checked {integrity.checkedEntries} of {integrity.totalEntries} audit entries in the integrity chain.</span></div></div>}
      <div className="admin-warning"><ShieldCheck size={17} /><span>Audit records are append-only and hash-chained to make changes detectable. This screen does not expose individual ballot choices.</span></div>
      <section className="management-panel">
        <div className="management-toolbar"><div><h2>Administrative activity</h2><p>Election, eligibility, registration, candidate-review, and result-publication events are recorded.</p></div><span className="panel-heading-icon"><ClipboardList size={18} /></span></div>
        {loading ? <div className="table-empty"><Clock3 size={22} /><b>Loading audit activity</b><span>Verifying the audit chain.</span></div> : audit?.entries.length ? (
          <div className="table-scroll"><table className="data-table audit-table"><thead><tr><th>Time</th><th>Action</th><th>Entity</th><th>Administrator</th><th>Details</th><th>Integrity hash</th></tr></thead><tbody>{audit.entries.map((entry) => <tr key={entry.id}><td>{new Date(entry.timestamp).toLocaleString()}</td><td>{entry.action.replaceAll('.', ' ')}</td><td>{entry.entityType}{entry.entityId ? ` · ${entry.entityId}` : ''}</td><td>{entry.administratorId}</td><td><code>{entry.details}</code></td><td><code>{entry.integrityHash.slice(0, 16)}…</code></td></tr>)}</tbody></table></div>
        ) : <div className="table-empty"><ClipboardList size={23} /><b>No audit activity</b><span>Administrative activity will appear here as it occurs.</span></div>}
      </section>
    </div>
  )
}

export default App
