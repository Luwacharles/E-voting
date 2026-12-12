const SESSION_COOKIE = '__Host-acusa_session'
const CSRF_COOKIE = '__Host-acusa_csrf'
const SESSION_TTL_SECONDS = 8 * 60 * 60
const PASSWORD_ITERATIONS = 310000
const encoder = new TextEncoder()
const DUMMY_PASSWORD_HASH = '$pbkdf2-sha256$310000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function corsHeaders(request, env) {
  const headers = new Headers({
    'Access-Control-Allow-Headers': 'Content-Type, X-CSRF-Token, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  })
  const origin = request.headers.get('Origin')
  const allowedOrigin = env.CORS_ORIGIN || 'http://localhost:5173'
  if (origin && origin === allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Credentials', 'true')
  }
  return headers
}

function json(request, env, body, status = 200) {
  const headers = corsHeaders(request, env)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  headers.set('X-Content-Type-Options', 'nosniff')
  return new Response(JSON.stringify(body), { status, headers })
}

function withSessionCookies(response, sessionToken, csrfToken) {
  const headers = new Headers(response.headers)
  const secure = '; Secure'
  headers.append('Set-Cookie', `${SESSION_COOKIE}=${sessionToken}; HttpOnly${secure}; SameSite=None; Path=/; Max-Age=${SESSION_TTL_SECONDS}`)
  headers.append('Set-Cookie', `${CSRF_COOKIE}=${csrfToken}${secure}; SameSite=None; Path=/; Max-Age=${SESSION_TTL_SECONDS}`)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

function clearSessionCookies(response) {
  const headers = new Headers(response.headers)
  headers.append('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0`)
  headers.append('Set-Cookie', `${CSRF_COOKIE}=; Secure; SameSite=None; Path=/; Max-Age=0`)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

function getCookie(request, name) {
  const cookies = request.headers.get('Cookie') || ''
  for (const part of cookies.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim()
  }
  return null
}

function bytesToBase64Url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

function randomToken(byteLength = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength))
  return bytesToBase64Url(bytes)
}

async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function constantTimeEqual(left, right) {
  const leftBytes = encoder.encode(left)
  const rightBytes = encoder.encode(right)
  let difference = leftBytes.length ^ rightBytes.length
  const length = Math.max(leftBytes.length, rightBytes.length)
  for (let index = 0; index < length; index += 1) {
    difference |= (leftBytes[index] || 0) ^ (rightBytes[index] || 0)
  }
  return difference === 0
}

async function derivePassword(password, salt, iterations = PASSWORD_ITERATIONS) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256,
  )
  return new Uint8Array(bits)
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const derived = await derivePassword(password, salt)
  return `$pbkdf2-sha256$${PASSWORD_ITERATIONS}$${bytesToBase64Url(salt)}$${bytesToBase64Url(derived)}`
}

async function verifyPassword(password, encodedHash) {
  const match = /^\$pbkdf2-sha256\$(\d{6})\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/.exec(encodedHash || '')
  if (!match || Number(match[1]) !== PASSWORD_ITERATIONS) {
    await derivePassword(password, new Uint8Array(16))
    return false
  }
  const salt = base64UrlToBytes(match[2])
  const expected = base64UrlToBytes(match[3])
  if (salt.length !== 16 || expected.length !== 32) {
    await derivePassword(password, new Uint8Array(16))
    return false
  }
  const actual = await derivePassword(password, salt)
  let difference = 0
  for (let index = 0; index < expected.length; index += 1) difference |= expected[index] ^ actual[index]
  return difference === 0
}

async function readJson(request) {
  const contentType = request.headers.get('Content-Type') || ''
  if (!contentType.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'Content-Type must be application/json.')
  }
  const body = await request.text()
  if (body.length > 16384) throw new HttpError(413, 'Request body is too large.')
  try {
    const value = JSON.parse(body)
    if (!value || Array.isArray(value) || typeof value !== 'object') {
      throw new HttpError(400, 'A JSON object is required.')
    }
    return value
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(400, 'Request body must contain valid JSON.')
  }
}

function requiredText(value, field, maxLength) {
  if (typeof value !== 'string') throw new HttpError(400, `${field} is required.`)
  const text = value.trim()
  if (!text || text.length > maxLength) throw new HttpError(400, `${field} must be between 1 and ${maxLength} characters.`)
  return text
}

function normalizeMatricNumber(value) {
  const matricNumber = requiredText(value, 'Matriculation number', 32).replace(/\s+/g, '').toUpperCase()
  if (!/^[A-Z0-9][A-Z0-9/-]{3,31}$/.test(matricNumber)) {
    throw new HttpError(400, 'Enter a valid matriculation number.')
  }
  return matricNumber
}

function normalizeEmail(value) {
  const email = requiredText(value, 'Email address', 254).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.')
  return email
}

function validatePassword(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128) {
    throw new HttpError(400, 'Password must be between 12 and 128 characters.')
  }
  return value
}

function validateLoginPassword(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 128) {
    throw new HttpError(400, 'Matriculation number or password is incorrect, or the account is not active.')
  }
  return value
}

function remoteAddress(request) {
  return request.headers.get('CF-Connecting-IP') || 'unknown'
}

async function consumeRateLimit(db, scope, subject, maximum, windowSeconds) {
  const now = Math.floor(Date.now() / 1000)
  const windowStart = Math.floor(now / windowSeconds) * windowSeconds
  const keyHash = await sha256(`${scope}:${subject.toLowerCase()}`)
  const result = await db.prepare(`
    INSERT INTO rate_limit_buckets (scope, key_hash, window_start, attempts)
    VALUES (?, ?, ?, 1)
    ON CONFLICT (scope, key_hash, window_start)
    DO UPDATE SET attempts = attempts + 1
    WHERE attempts < ?
    RETURNING attempts
  `).bind(scope, keyHash, windowStart, maximum).all()
  if (Math.floor(Math.random() * 100) === 0) {
    await db.prepare('DELETE FROM rate_limit_buckets WHERE window_start < ?').bind(now - 7 * 86400).run()
  }
  return result.results.length > 0
}

async function recordAttempt(db, type, identity, ipAddress, successful) {
  const identityHash = await sha256(`${type}:${identity.toLowerCase()}`)
  await db.prepare(`
    INSERT INTO login_attempts (id, identity, ip_address, successful, attempt_type)
    VALUES (?, ?, ?, ?, ?)
  `).bind(crypto.randomUUID(), identityHash, ipAddress, successful ? 1 : 0, type).run()
}

async function currentSession(request, env) {
  const token = getCookie(request, SESSION_COOKIE)
  if (!token) return null
  const tokenHash = await sha256(token)
  return env.acusa_election_db.prepare(`
    SELECT s.id AS sessionId, s.csrf_token_hash AS csrfTokenHash,
      u.id, u.matric_number AS matricNumber, u.first_name AS firstName,
      u.last_name AS lastName, u.email, u.department, u.faculty, u.level,
      u.role, a.permission_level AS permissionLevel
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN administrators a ON a.user_id = u.id
    WHERE s.token_hash = ?
      AND s.revoked_at IS NULL
      AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      AND u.account_status = 'active'
      AND u.verification_status = 'approved'
  `).bind(tokenHash).first()
}

function publicUser(user) {
  return {
    id: user.id,
    matricNumber: user.matricNumber,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    department: user.department,
    faculty: user.faculty,
    level: user.level,
    role: user.role,
    permissionLevel: user.permissionLevel || null,
  }
}

async function requireCsrf(request, session) {
  if (!session) throw new HttpError(401, 'Sign-in is required.')
  const cookieToken = getCookie(request, CSRF_COOKIE)
  const headerToken = request.headers.get('X-CSRF-Token')
  if (!cookieToken || !headerToken || !constantTimeEqual(cookieToken, headerToken)) {
    throw new HttpError(403, 'The request could not be verified. Refresh and try again.')
  }
  const csrfHash = await sha256(cookieToken)
  if (!constantTimeEqual(csrfHash, session.csrfTokenHash)) {
    throw new HttpError(403, 'The request could not be verified. Refresh and try again.')
  }
}

async function startSession(db, userId) {
  const token = randomToken()
  const csrfToken = randomToken()
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString()
  await db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, csrf_token_hash, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `).bind(crypto.randomUUID(), userId, await sha256(token), await sha256(csrfToken), expiresAt).run()
  return { token, csrfToken }
}

async function registerStudent(request, env) {
  const body = await readJson(request)
  const matricNumber = normalizeMatricNumber(body.matricNumber)
  const firstName = requiredText(body.firstName, 'First name', 80)
  const lastName = requiredText(body.lastName, 'Last name', 80)
  const email = normalizeEmail(body.email)
  const department = requiredText(body.department, 'Department', 120)
  const level = requiredText(body.level, 'Level', 20)
  const password = validatePassword(body.password)
  const ipAddress = remoteAddress(request)
  const identity = `registration:${matricNumber}`
  const identityAllowed = await consumeRateLimit(env.acusa_election_db, 'registration-identity', matricNumber, 3, 3600)
  const ipAllowed = await consumeRateLimit(env.acusa_election_db, 'registration-ip', ipAddress, 10, 3600)
  if (!identityAllowed || !ipAllowed) {
    await recordAttempt(env.acusa_election_db, 'registration', identity, ipAddress, false)
    throw new HttpError(429, 'Too many registration attempts. Try again later.')
  }

  const passwordHash = await hashPassword(password)
  const userId = crypto.randomUUID()

  try {
    await env.acusa_election_db.prepare(`
      INSERT INTO users (
        id, matric_number, first_name, last_name, email, department, level,
        password_hash, role, account_status, verification_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'student', 'disabled', 'pending')
    `).bind(userId, matricNumber, firstName, lastName, email, department, level, passwordHash).run()
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) {
      await recordAttempt(env.acusa_election_db, 'registration', identity, ipAddress, false)
      throw new HttpError(409, 'An account request could not be created with those details. Check your information or contact ACUSA support.')
    }
    throw error
  }

  await recordAttempt(env.acusa_election_db, 'registration', identity, ipAddress, true)
  return json(request, env, {
    message: 'Your account request was received and is pending administrator verification. Election eligibility is handled separately.',
  }, 201)
}

async function login(request, env) {
  const body = await readJson(request)
  const matricNumber = normalizeMatricNumber(body.matricNumber)
  const password = validateLoginPassword(body.password)
  const portal = body.portal
  if (portal !== 'student' && portal !== 'admin') throw new HttpError(400, 'Choose a valid sign-in portal.')

  const db = env.acusa_election_db
  const ipAddress = remoteAddress(request)
  const identityAllowed = await consumeRateLimit(db, 'login-identity', matricNumber, 5, 900)
  const ipAllowed = await consumeRateLimit(db, 'login-ip', ipAddress, 20, 900)
  if (!identityAllowed || !ipAllowed) {
    await recordAttempt(db, 'login', matricNumber, ipAddress, false)
    throw new HttpError(429, 'Too many sign-in attempts. Try again later.')
  }

  const user = await db.prepare(`
    SELECT u.id, u.matric_number AS matricNumber, u.first_name AS firstName,
      u.last_name AS lastName, u.email, u.department, u.faculty, u.level, u.role,
      u.account_status AS accountStatus, u.verification_status AS verificationStatus,
      u.password_hash AS passwordHash, a.permission_level AS permissionLevel
    FROM users u
    LEFT JOIN administrators a ON a.user_id = u.id
    WHERE u.matric_number = ?
  `).bind(matricNumber).first()
  const passwordMatches = await verifyPassword(password, user?.passwordHash || DUMMY_PASSWORD_HASH)
  const portalMatches = portal === 'student'
    ? user?.role === 'student'
    : (user?.role === 'admin' || user?.role === 'super_admin') && Boolean(user?.permissionLevel)
  const authenticated = Boolean(
    user &&
    passwordMatches &&
    portalMatches &&
    user.accountStatus === 'active' &&
    user.verificationStatus === 'approved',
  )
  await recordAttempt(db, 'login', matricNumber, ipAddress, authenticated)
  if (!authenticated) throw new HttpError(401, 'Matriculation number or password is incorrect, or the account is not active.')

  const session = await startSession(db, user.id)
  const response = json(request, env, { user: publicUser(user) })
  return withSessionCookies(response, session.token, session.csrfToken)
}

async function bootstrapStatus(request, env) {
  const result = await env.acusa_election_db.prepare('SELECT COUNT(*) AS count FROM administrators').first()
  return json(request, env, {
    available: Boolean(env.ADMIN_BOOTSTRAP_TOKEN) && result.count === 0,
  })
}

async function bootstrapAdmin(request, env) {
  if (!env.ADMIN_BOOTSTRAP_TOKEN || env.ADMIN_BOOTSTRAP_TOKEN.length < 32) {
    throw new HttpError(503, 'Administrator setup is not configured. Set a long one-time bootstrap token first.')
  }
  const ipAddress = remoteAddress(request)
  if (!await consumeRateLimit(env.acusa_election_db, 'bootstrap-ip', ipAddress, 5, 3600)) {
    await recordAttempt(env.acusa_election_db, 'bootstrap', 'rate-limited', ipAddress, false)
    throw new HttpError(429, 'Too many setup attempts. Try again later.')
  }
  const header = request.headers.get('Authorization') || ''
  const suppliedToken = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!constantTimeEqual(suppliedToken, env.ADMIN_BOOTSTRAP_TOKEN)) {
    await recordAttempt(env.acusa_election_db, 'bootstrap', 'invalid-token', ipAddress, false)
    throw new HttpError(401, 'Administrator setup authorization failed.')
  }

  const body = await readJson(request)
  const matricNumber = normalizeMatricNumber(body.matricNumber)
  const firstName = requiredText(body.firstName, 'First name', 80)
  const lastName = requiredText(body.lastName, 'Last name', 80)
  const email = normalizeEmail(body.email)
  const department = requiredText(body.department, 'Department', 120)
  const level = requiredText(body.level, 'Level', 20)
  const password = validatePassword(body.password)
  const db = env.acusa_election_db
  const existing = await db.prepare('SELECT COUNT(*) AS count FROM administrators').first()
  if (existing.count > 0) throw new HttpError(409, 'Administrator bootstrap has already been completed.')

  const userId = crypto.randomUUID()
  const adminId = crypto.randomUUID()
  const sessionId = crypto.randomUUID()
  const token = randomToken()
  const csrfToken = randomToken()
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString()
  const passwordHash = await hashPassword(password)
  let results
  try {
    results = await db.batch([
      db.prepare(`
        INSERT INTO users (
          id, matric_number, first_name, last_name, email, department, level,
          password_hash, role, account_status, verification_status
        )
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'super_admin', 'active', 'approved'
        WHERE NOT EXISTS (SELECT 1 FROM administrators)
      `).bind(userId, matricNumber, firstName, lastName, email, department, level, passwordHash),
      db.prepare(`
        INSERT INTO administrators (id, user_id, permission_level)
        SELECT ?, id, 'full' FROM users WHERE id = ?
      `).bind(adminId, userId),
      db.prepare(`
        INSERT INTO sessions (id, user_id, token_hash, csrf_token_hash, expires_at)
        SELECT ?, u.id, ?, ?, ?
        FROM users u JOIN administrators a ON a.user_id = u.id
        WHERE u.id = ? AND a.id = ?
      `).bind(sessionId, await sha256(token), await sha256(csrfToken), expiresAt, userId, adminId),
      db.prepare(`
        INSERT INTO login_attempts (id, identity, ip_address, successful, attempt_type)
        SELECT ?, ?, ?, 1, 'bootstrap'
        WHERE EXISTS (SELECT 1 FROM sessions WHERE id = ?)
      `).bind(crypto.randomUUID(), matricNumber, ipAddress, sessionId),
    ])
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) {
      throw new HttpError(409, 'An account already uses those details, or administrator bootstrap has already been completed.')
    }
    throw error
  }
  if (results[0].meta.changes !== 1) {
    throw new HttpError(409, 'Administrator bootstrap has already been completed or these details are already in use.')
  }
  await appendAuditLog(db, adminId, 'administrator.bootstrapped', 'administrator', adminId, {})

  const user = {
    id: userId,
    matricNumber,
    firstName,
    lastName,
    email,
    department,
    faculty: null,
    level,
    role: 'super_admin',
    permissionLevel: 'full',
  }
  return withSessionCookies(json(request, env, { user }), token, csrfToken)
}

async function requireAdministrator(request, env, { full = false, csrf = false } = {}) {
  const session = await currentSession(request, env)
  if (!session || (session.role !== 'admin' && session.role !== 'super_admin')) {
    throw new HttpError(401, 'Administrator sign-in is required.')
  }
  const administrator = await env.acusa_election_db.prepare(`
    SELECT id, permission_level AS permissionLevel
    FROM administrators WHERE user_id = ?
  `).bind(session.id).first()
  if (!administrator || (full && administrator.permissionLevel !== 'full')) {
    throw new HttpError(403, full ? 'Full administrator permission is required.' : 'Administrator access is not configured for this account.')
  }
  if (csrf) await requireCsrf(request, session)
  return { session, administrator }
}

function auditHashInput(entry) {
  return JSON.stringify([
    entry.id,
    entry.administratorId,
    entry.action,
    entry.entityType,
    entry.entityId,
    entry.details,
    entry.previousHash,
    entry.timestamp,
  ])
}

async function createAuditEntry(db, administratorId, action, entityType, entityId, details) {
  const previous = await db.prepare(`
    SELECT integrity_hash AS integrityHash
    FROM audit_logs ORDER BY rowid DESC LIMIT 1
  `).first()
  const entry = {
    id: crypto.randomUUID(),
    administratorId,
    action,
    entityType,
    entityId,
    details: JSON.stringify(details),
    previousHash: previous?.integrityHash || null,
    timestamp: new Date().toISOString(),
  }
  entry.integrityHash = await sha256(auditHashInput(entry))
  return entry
}

function insertAuditEntry(db, entry) {
  return db.prepare(`
    INSERT INTO audit_logs (
      id, administrator_id, action, entity_type, entity_id, details,
      previous_hash, integrity_hash, timestamp
    )
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE (
      SELECT integrity_hash FROM audit_logs ORDER BY rowid DESC LIMIT 1
    ) IS ?
  `).bind(
    entry.id,
    entry.administratorId,
    entry.action,
    entry.entityType,
    entry.entityId,
    entry.details,
    entry.previousHash,
    entry.integrityHash,
    entry.timestamp,
    entry.previousHash,
  )
}

async function appendAuditLog(db, administratorId, action, entityType, entityId, details) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const entry = await createAuditEntry(db, administratorId, action, entityType, entityId, details)
    const result = await insertAuditEntry(db, entry).run()
    if (result.meta.changes === 1) return entry
  }
  throw new Error('Could not append the administrative audit event after concurrent updates.')
}

function optionalText(value, field, maxLength) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') throw new HttpError(400, `${field} must be text.`)
  const text = value.trim()
  if (text.length > maxLength) throw new HttpError(400, `${field} cannot exceed ${maxLength} characters.`)
  return text || null
}

function normalizeDateTime(value, field) {
  if (typeof value !== 'string' || !value.trim()) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) throw new HttpError(400, `${field} must be a valid date and time.`)
  return date.toISOString()
}

function validateElectionDates(startDate, endDate) {
  if (startDate && endDate && new Date(endDate) <= new Date(startDate)) {
    throw new HttpError(400, 'The closing time must be after the opening time.')
  }
}

async function getElection(db, electionId) {
  const election = await db.prepare(`
    SELECT id, title, description, start_date AS startDate, end_date AS endDate,
      status, created_at AS createdAt
    FROM elections WHERE id = ?
  `).bind(electionId).first()
  if (!election) throw new HttpError(404, 'Election not found.')
  return election
}

async function requireDraftElection(db, electionId) {
  const election = await getElection(db, electionId)
  if (election.status !== 'draft') {
    throw new HttpError(409, 'Only draft elections can be changed.')
  }
  return election
}

async function listElections(request, env) {
  await requireAdministrator(request, env)
  const { results } = await env.acusa_election_db.prepare(`
    SELECT e.id, e.title, e.description, e.start_date AS startDate,
      e.end_date AS endDate, e.status, e.created_at AS createdAt,
      (SELECT COUNT(*) FROM positions p WHERE p.election_id = e.id) AS positionCount,
      (SELECT COUNT(*) FROM candidates c WHERE c.election_id = e.id AND c.approval_status = 'approved') AS approvedCandidateCount,
      (SELECT COUNT(*) FROM voter_eligibility v WHERE v.election_id = e.id AND v.eligibility_status = 'eligible') AS eligibleVoterCount
    FROM elections e
    ORDER BY e.created_at DESC
    LIMIT 100
  `).all()
  return json(request, env, { elections: results })
}

async function createElection(request, env) {
  const { administrator } = await requireAdministrator(request, env, { csrf: true })
  const body = await readJson(request)
  const title = requiredText(body.title, 'Election title', 120)
  const description = optionalText(body.description, 'Description', 1000)
  const startDate = normalizeDateTime(body.startDate, 'Opening date')
  const endDate = normalizeDateTime(body.endDate, 'Closing date')
  validateElectionDates(startDate, endDate)
  if (!startDate || !endDate) throw new HttpError(400, 'Opening and closing dates are required.')
  const id = crypto.randomUUID()
  await env.acusa_election_db.prepare(`
    INSERT INTO elections (id, title, description, start_date, end_date, status)
    VALUES (?, ?, ?, ?, ?, 'draft')
  `).bind(id, title, description, startDate, endDate).run()
  await appendAuditLog(env.acusa_election_db, administrator.id, 'election.created', 'election', id, {})
  return json(request, env, { election: await getElection(env.acusa_election_db, id) }, 201)
}

async function updateElection(request, env, electionId) {
  const { administrator } = await requireAdministrator(request, env, { csrf: true })
  const db = env.acusa_election_db
  const existing = await requireDraftElection(db, electionId)
  const body = await readJson(request)
  const title = body.title === undefined ? existing.title : requiredText(body.title, 'Election title', 120)
  const description = body.description === undefined ? existing.description : optionalText(body.description, 'Description', 1000)
  const startDate = body.startDate === undefined ? existing.startDate : normalizeDateTime(body.startDate, 'Opening date')
  const endDate = body.endDate === undefined ? existing.endDate : normalizeDateTime(body.endDate, 'Closing date')
  validateElectionDates(startDate, endDate)
  await db.prepare(`
    UPDATE elections SET title = ?, description = ?, start_date = ?, end_date = ?
    WHERE id = ? AND status = 'draft'
  `).bind(title, description, startDate, endDate, electionId).run()
  await appendAuditLog(db, administrator.id, 'election.updated', 'election', electionId, {
    changedFields: ['title', 'description', 'startDate', 'endDate'].filter((field) => body[field] !== undefined),
  })
  return json(request, env, { election: await getElection(db, electionId) })
}

async function changeElectionStatus(request, env, electionId) {
  const { administrator } = await requireAdministrator(request, env, { csrf: true })
  const body = await readJson(request)
  const db = env.acusa_election_db
  const election = await getElection(db, electionId)
  const transitions = { draft: 'active', active: 'closed', closed: 'archived' }
  if (transitions[election.status] !== body.status) {
    throw new HttpError(409, 'Election status can only move from draft to active, active to closed, and closed to archived.')
  }
  if (body.status === 'active') {
    if (!election.startDate || !election.endDate || new Date(election.endDate) <= new Date()) {
      throw new HttpError(409, 'Set valid future election dates before activation.')
    }
    const activeElection = await db.prepare(`
      SELECT id FROM elections WHERE status = 'active' AND id != ? LIMIT 1
    `).bind(electionId).first()
    if (activeElection) throw new HttpError(409, 'Close the current active election before activating another.')
    const readiness = await db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM positions WHERE election_id = ?) AS positionCount,
        (SELECT COUNT(*) FROM voter_eligibility WHERE election_id = ? AND eligibility_status = 'eligible') AS voterCount,
        (SELECT COUNT(*) FROM positions p WHERE p.election_id = ?
          AND NOT EXISTS (
            SELECT 1 FROM candidates c
            WHERE c.position_id = p.id AND c.election_id = p.election_id
              AND c.approval_status = 'approved'
          )
        ) AS positionsWithoutCandidates
    `).bind(electionId, electionId, electionId).first()
    if (readiness.positionCount < 1 || readiness.voterCount < 1 || readiness.positionsWithoutCandidates > 0) {
      throw new HttpError(409, 'Before activation, add positions, approve at least one candidate for every position, and assign eligible voters.')
    }
  }
  const result = await db.prepare(`
    UPDATE elections SET status = ? WHERE id = ? AND status = ?
  `).bind(body.status, electionId, election.status).run()
  if (result.meta.changes !== 1) throw new HttpError(409, 'Election status changed; refresh and try again.')
  await appendAuditLog(db, administrator.id, 'election.status_changed', 'election', electionId, {
    from: election.status,
    to: body.status,
  })
  return json(request, env, { election: await getElection(db, electionId) })
}

async function listPositions(request, env, electionId) {
  await requireAdministrator(request, env)
  await getElection(env.acusa_election_db, electionId)
  const { results } = await env.acusa_election_db.prepare(`
    SELECT p.id, p.election_id AS electionId, p.position_name AS positionName,
      p.description, p.is_mandatory AS isMandatory, p.display_order AS displayOrder,
      (SELECT COUNT(*) FROM candidates c WHERE c.position_id = p.id) AS candidateCount,
      (SELECT COUNT(*) FROM candidates c WHERE c.position_id = p.id AND c.approval_status = 'approved') AS approvedCandidateCount
    FROM positions p
    WHERE p.election_id = ?
    ORDER BY p.display_order, p.created_at
  `).bind(electionId).all()
  return json(request, env, { positions: results })
}

async function createPosition(request, env, electionId) {
  const { administrator } = await requireAdministrator(request, env, { csrf: true })
  const db = env.acusa_election_db
  await requireDraftElection(db, electionId)
  const body = await readJson(request)
  const positionName = requiredText(body.positionName, 'Position name', 100)
  const description = optionalText(body.description, 'Description', 500)
  if (body.isMandatory !== undefined && typeof body.isMandatory !== 'boolean') {
    throw new HttpError(400, 'Required selection must be true or false.')
  }
  const order = await db.prepare('SELECT COALESCE(MAX(display_order), 0) + 1 AS nextOrder FROM positions WHERE election_id = ?').bind(electionId).first()
  if (order.nextOrder > 100) throw new HttpError(409, 'An election cannot have more than 100 positions.')
  const id = crypto.randomUUID()
  try {
    await db.prepare(`
      INSERT INTO positions (id, election_id, position_name, description, is_mandatory, display_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(id, electionId, positionName, description, body.isMandatory === false ? 0 : 1, order.nextOrder).run()
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) throw new HttpError(409, 'That position already exists in this election.')
    throw error
  }
  const position = await db.prepare(`
    SELECT id, election_id AS electionId, position_name AS positionName,
      description, is_mandatory AS isMandatory, display_order AS displayOrder
    FROM positions WHERE id = ?
  `).bind(id).first()
  await appendAuditLog(db, administrator.id, 'position.created', 'position', id, { electionId })
  return json(request, env, { position }, 201)
}

async function updatePosition(request, env, positionId) {
  const { administrator } = await requireAdministrator(request, env, { csrf: true })
  const db = env.acusa_election_db
  const position = await db.prepare('SELECT * FROM positions WHERE id = ?').bind(positionId).first()
  if (!position) throw new HttpError(404, 'Position not found.')
  await requireDraftElection(db, position.election_id)
  const body = await readJson(request)
  const positionName = body.positionName === undefined ? position.position_name : requiredText(body.positionName, 'Position name', 100)
  const description = body.description === undefined ? position.description : optionalText(body.description, 'Description', 500)
  const isMandatory = body.isMandatory === undefined ? position.is_mandatory : body.isMandatory === false ? 0 : body.isMandatory === true ? 1 : null
  if (isMandatory === null) throw new HttpError(400, 'Required selection must be true or false.')
  try {
    await db.prepare('UPDATE positions SET position_name = ?, description = ?, is_mandatory = ? WHERE id = ?')
      .bind(positionName, description, isMandatory, positionId).run()
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) throw new HttpError(409, 'That position already exists in this election.')
    throw error
  }
  await appendAuditLog(db, administrator.id, 'position.updated', 'position', positionId, {
    changedFields: ['positionName', 'description', 'isMandatory'].filter((field) => body[field] !== undefined),
  })
  return json(request, env, { position: await db.prepare(`
    SELECT id, election_id AS electionId, position_name AS positionName,
      description, is_mandatory AS isMandatory, display_order AS displayOrder
    FROM positions WHERE id = ?
  `).bind(positionId).first() })
}

async function deletePosition(request, env, positionId) {
  const { administrator } = await requireAdministrator(request, env, { csrf: true })
  const db = env.acusa_election_db
  const position = await db.prepare('SELECT id, election_id AS electionId FROM positions WHERE id = ?').bind(positionId).first()
  if (!position) throw new HttpError(404, 'Position not found.')
  await requireDraftElection(db, position.electionId)
  await db.prepare('DELETE FROM positions WHERE id = ?').bind(positionId).run()
  await appendAuditLog(db, administrator.id, 'position.deleted', 'position', positionId, { electionId: position.electionId })
  return json(request, env, { deleted: true })
}

async function listCandidates(request, env, electionId) {
  await requireAdministrator(request, env)
  await getElection(env.acusa_election_db, electionId)
  const { results } = await env.acusa_election_db.prepare(`
    SELECT c.id, c.election_id AS electionId, c.position_id AS positionId,
      p.position_name AS positionName, c.full_name AS fullName,
      c.department, c.level, c.photograph_url AS photographUrl,
      c.manifesto, c.approval_status AS approvalStatus, c.created_at AS createdAt
    FROM candidates c JOIN positions p ON p.id = c.position_id
    WHERE c.election_id = ?
    ORDER BY p.display_order, c.full_name
    LIMIT 500
  `).bind(electionId).all()
  return json(request, env, { candidates: results })
}

async function createCandidate(request, env, electionId) {
  const { administrator } = await requireAdministrator(request, env, { csrf: true })
  const db = env.acusa_election_db
  await requireDraftElection(db, electionId)
  const body = await readJson(request)
  const positionId = requiredText(body.positionId, 'Position', 36)
  const position = await db.prepare('SELECT id FROM positions WHERE id = ? AND election_id = ?').bind(positionId, electionId).first()
  if (!position) throw new HttpError(400, 'Choose a position from this election.')
  const fullName = requiredText(body.fullName, 'Candidate name', 160)
  const department = optionalText(body.department, 'Department', 120)
  const level = optionalText(body.level, 'Level', 20)
  const manifesto = optionalText(body.manifesto, 'Manifesto', 4000)
  const photographUrl = optionalText(body.photographUrl, 'Photograph URL', 2048)
  if (photographUrl) {
    let url
    try { url = new URL(photographUrl) } catch { throw new HttpError(400, 'Photograph URL must be a valid HTTPS URL.') }
    if (url.protocol !== 'https:') throw new HttpError(400, 'Photograph URL must use HTTPS.')
  }
  const id = crypto.randomUUID()
  await db.prepare(`
    INSERT INTO candidates (id, election_id, position_id, full_name, department, level, photograph_url, manifesto)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(id, electionId, positionId, fullName, department, level, photographUrl, manifesto).run()
  await appendAuditLog(db, administrator.id, 'candidate.created', 'candidate', id, { electionId, positionId })
  return json(request, env, { candidate: await db.prepare(`
    SELECT c.id, c.election_id AS electionId, c.position_id AS positionId,
      p.position_name AS positionName, c.full_name AS fullName,
      c.department, c.level, c.photograph_url AS photographUrl,
      c.manifesto, c.approval_status AS approvalStatus, c.created_at AS createdAt
    FROM candidates c JOIN positions p ON p.id = c.position_id WHERE c.id = ?
  `).bind(id).first() }, 201)
}

async function reviewCandidate(request, env, candidateId) {
  const { administrator } = await requireAdministrator(request, env, { csrf: true })
  const body = await readJson(request)
  if (body.decision !== 'approved' && body.decision !== 'rejected') {
    throw new HttpError(400, 'Decision must be approved or rejected.')
  }
  const db = env.acusa_election_db
  const candidate = await db.prepare(`
    SELECT c.id, c.election_id AS electionId, c.approval_status AS approvalStatus
    FROM candidates c WHERE c.id = ?
  `).bind(candidateId).first()
  if (!candidate) throw new HttpError(404, 'Candidate not found.')
  await requireDraftElection(db, candidate.electionId)
  if (candidate.approvalStatus !== 'pending') throw new HttpError(409, 'Only pending candidates can be reviewed.')
  const result = await db.prepare(`
    UPDATE candidates SET approval_status = ?
    WHERE id = ? AND approval_status = 'pending'
  `).bind(body.decision, candidateId).run()
  if (result.meta.changes !== 1) throw new HttpError(409, 'Candidate status changed; refresh and try again.')
  await appendAuditLog(db, administrator.id, 'candidate.reviewed', 'candidate', candidateId, {
    decision: body.decision,
    electionId: candidate.electionId,
  })
  return json(request, env, { candidate: await db.prepare(`
    SELECT c.id, c.election_id AS electionId, c.position_id AS positionId,
      p.position_name AS positionName, c.full_name AS fullName,
      c.department, c.level, c.photograph_url AS photographUrl,
      c.manifesto, c.approval_status AS approvalStatus, c.created_at AS createdAt
    FROM candidates c JOIN positions p ON p.id = c.position_id WHERE c.id = ?
  `).bind(candidateId).first() })
}

async function listElectionVoters(request, env, electionId) {
  await requireAdministrator(request, env, { full: true })
  await getElection(env.acusa_election_db, electionId)
  const query = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 100)
  const { results } = await env.acusa_election_db.prepare(`
    SELECT u.id AS userId, u.matric_number AS matricNumber,
      u.first_name AS firstName, u.last_name AS lastName,
      u.department, u.level,
      COALESCE(v.eligibility_status, 'ineligible') AS eligibilityStatus
    FROM users u
    LEFT JOIN voter_eligibility v ON v.user_id = u.id AND v.election_id = ?
    WHERE u.role = 'student' AND u.account_status = 'active' AND u.verification_status = 'approved'
      AND (? = '' OR u.matric_number LIKE '%' || ? || '%'
        OR u.first_name LIKE '%' || ? || '%' OR u.last_name LIKE '%' || ? || '%')
    ORDER BY u.matric_number
    LIMIT 500
  `).bind(electionId, query, query, query, query).all()
  return json(request, env, { voters: results })
}

async function updateElectionVoters(request, env, electionId) {
  const { administrator } = await requireAdministrator(request, env, { full: true, csrf: true })
  const db = env.acusa_election_db
  await requireDraftElection(db, electionId)
  const body = await readJson(request)
  if (!Array.isArray(body.matricNumbers) || body.matricNumbers.length < 1 || body.matricNumbers.length > 50) {
    throw new HttpError(400, 'Provide between 1 and 50 matriculation numbers.')
  }
  if (body.eligibilityStatus !== 'eligible' && body.eligibilityStatus !== 'ineligible') {
    throw new HttpError(400, 'Eligibility status must be eligible or ineligible.')
  }
  const matricNumbers = [...new Set(body.matricNumbers.map(normalizeMatricNumber))]
  const placeholders = matricNumbers.map(() => '?').join(', ')
  const { results: students } = await db.prepare(`
    SELECT id, matric_number AS matricNumber FROM users
    WHERE role = 'student' AND account_status = 'active'
      AND verification_status = 'approved' AND matric_number IN (${placeholders})
  `).bind(...matricNumbers).all()
  const found = new Set(students.map((student) => student.matricNumber))
  const invalid = matricNumbers.filter((matricNumber) => !found.has(matricNumber))
  if (invalid.length) {
    throw new HttpError(400, `No approved active student account was found for: ${invalid.join(', ')}.`)
  }
  const statements = students.map((student) => db.prepare(`
    INSERT INTO voter_eligibility (id, election_id, user_id, eligibility_status)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (election_id, user_id)
    DO UPDATE SET eligibility_status = excluded.eligibility_status
  `).bind(crypto.randomUUID(), electionId, student.id, body.eligibilityStatus))
  await db.batch(statements)
  await appendAuditLog(db, administrator.id, 'voters.eligibility_updated', 'election', electionId, {
    count: students.length,
    eligibilityStatus: body.eligibilityStatus,
  })
  return json(request, env, { updated: students.length, eligibilityStatus: body.eligibilityStatus })
}

function votingWindowOpen(election, now = Date.now()) {
  const start = Date.parse(election.startDate)
  const end = Date.parse(election.endDate)
  return election.status === 'active' && Number.isFinite(start) && Number.isFinite(end) && start <= now && now < end
}

async function currentActiveElection(db) {
  return db.prepare(`
    SELECT id, title, description, start_date AS startDate, end_date AS endDate, status
    FROM elections
    WHERE status = 'active'
    ORDER BY start_date DESC
    LIMIT 1
  `).first()
}

async function getBallotPositions(db, electionId) {
  const { results } = await db.prepare(`
    SELECT p.id, p.position_name AS positionName, p.description,
      p.is_mandatory AS isMandatory, p.display_order AS displayOrder,
      c.id AS candidateId, c.full_name AS fullName, c.department, c.level,
      c.photograph_url AS photographUrl, c.manifesto
    FROM positions p
    LEFT JOIN candidates c
      ON c.position_id = p.id AND c.election_id = p.election_id
      AND c.approval_status = 'approved'
    WHERE p.election_id = ?
    ORDER BY p.display_order, c.full_name
  `).bind(electionId).all()

  const positions = new Map()
  for (const row of results) {
    let position = positions.get(row.id)
    if (!position) {
      position = {
        id: row.id,
        positionName: row.positionName,
        description: row.description,
        isMandatory: Boolean(row.isMandatory),
        displayOrder: row.displayOrder,
        candidates: [],
      }
      positions.set(row.id, position)
    }
    if (row.candidateId) {
      position.candidates.push({
        candidateId: row.candidateId,
        fullName: row.fullName,
        department: row.department,
        level: row.level,
        photographUrl: row.photographUrl,
        manifesto: row.manifesto,
      })
    }
  }
  return [...positions.values()]
}

async function requireStudent(request, env, { csrf = false } = {}) {
  const session = await currentSession(request, env)
  if (!session || session.role !== 'student') throw new HttpError(401, 'Student sign-in is required.')
  if (csrf) await requireCsrf(request, session)
  return session
}

async function getStudentBallot(request, env) {
  const session = await requireStudent(request, env)
  const db = env.acusa_election_db
  const election = await currentActiveElection(db)
  if (!election) return json(request, env, { votingOpen: false, election: null, eligible: false, alreadyVoted: false, positions: [] })

  const eligibility = await db.prepare(`
    SELECT eligibility_status AS eligibilityStatus
    FROM voter_eligibility WHERE election_id = ? AND user_id = ?
  `).bind(election.id, session.id).first()
  const eligible = eligibility?.eligibilityStatus === 'eligible'
  if (!eligible) {
    return json(request, env, { votingOpen: votingWindowOpen(election), election, eligible: false, alreadyVoted: false, positions: [] })
  }

  const participation = await db.prepare(`
    SELECT 1 AS submitted
    FROM voter_participation
    WHERE election_id = ? AND user_id = ?
    LIMIT 1
  `).bind(election.id, session.id).first()
  if (participation) {
    return json(request, env, { votingOpen: votingWindowOpen(election), election, eligible: true, alreadyVoted: true, positions: [] })
  }

  const votingOpen = votingWindowOpen(election)
  return json(request, env, {
    votingOpen,
    election,
    eligible: true,
    alreadyVoted: false,
    positions: votingOpen ? await getBallotPositions(db, election.id) : [],
  })
}

async function submitStudentBallot(request, env) {
  const session = await requireStudent(request, env, { csrf: true })
  const body = await readJson(request)
  const electionId = requiredText(body.electionId, 'Election', 36)
  if (!Array.isArray(body.selections) || body.selections.length < 1 || body.selections.length > 100) {
    throw new HttpError(400, 'Select at least one candidate and no more than 100 positions.')
  }

  const db = env.acusa_election_db
  const election = await getElection(db, electionId)
  if (!votingWindowOpen(election)) throw new HttpError(409, 'Voting is not currently open for this election.')
  const activeElection = await currentActiveElection(db)
  if (!activeElection || activeElection.id !== electionId) {
    throw new HttpError(409, 'This is not the active election currently accepting ballots.')
  }
  const eligibility = await db.prepare(`
    SELECT eligibility_status AS eligibilityStatus
    FROM voter_eligibility WHERE election_id = ? AND user_id = ?
  `).bind(electionId, session.id).first()
  if (eligibility?.eligibilityStatus !== 'eligible') {
    throw new HttpError(403, 'You are not eligible to vote in this election.')
  }
  const existingParticipation = await db.prepare(`
    SELECT 1 AS submitted FROM voter_participation
    WHERE election_id = ? AND user_id = ? LIMIT 1
  `).bind(electionId, session.id).first()
  if (existingParticipation) throw new HttpError(409, 'A ballot has already been submitted for this election.')

  const positions = await getBallotPositions(db, electionId)
  if (!positions.length) throw new HttpError(409, 'This election has no positions to vote on.')
  const positionById = new Map(positions.map((position) => [
    position.id,
    { isMandatory: position.isMandatory, candidateIds: new Set(position.candidates.map((candidate) => candidate.candidateId)) },
  ]))
  const selectedPositionIds = new Set()
  const selections = body.selections.map((selection) => {
    if (!selection || typeof selection !== 'object' || Array.isArray(selection)) {
      throw new HttpError(400, 'Each selection must include a position and candidate.')
    }
    const positionId = requiredText(selection.positionId, 'Position', 36)
    const candidateId = requiredText(selection.candidateId, 'Candidate', 36)
    const position = positionById.get(positionId)
    if (!position) throw new HttpError(400, 'A selected position does not belong to this election.')
    if (selectedPositionIds.has(positionId)) throw new HttpError(400, 'Select no more than one candidate for each position.')
    if (!position.candidateIds.has(candidateId)) {
      throw new HttpError(400, 'Each candidate must be approved and belong to its selected position.')
    }
    selectedPositionIds.add(positionId)
    return { positionId, candidateId }
  })
  if (positions.some((position) => position.isMandatory && !selectedPositionIds.has(position.id))) {
    throw new HttpError(400, 'Select one candidate for every required position.')
  }

  const anonymousReceiptId = crypto.randomUUID()
  const statements = [
    db.prepare(`
      INSERT INTO anonymous_ballot_receipts (anonymous_receipt_id, election_id)
      SELECT ?, ?
      WHERE EXISTS (
        SELECT 1
        FROM elections e
        JOIN users u ON u.id = ?
        JOIN voter_eligibility v ON v.election_id = e.id AND v.user_id = u.id
        WHERE e.id = ? AND e.status = 'active'
          AND julianday(e.start_date) <= julianday('now')
          AND julianday(e.end_date) > julianday('now')
          AND NOT EXISTS (
            SELECT 1 FROM elections other
            WHERE other.status = 'active' AND other.id != e.id
          )
          AND u.role = 'student' AND u.account_status = 'active'
          AND u.verification_status = 'approved'
          AND v.eligibility_status = 'eligible'
          AND EXISTS (
            SELECT 1 FROM sessions s
            WHERE s.id = ? AND s.user_id = u.id AND s.revoked_at IS NULL
              AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          )
          AND NOT EXISTS (
            SELECT 1 FROM voter_participation p
            WHERE p.election_id = e.id AND p.user_id = u.id
          )
      )
    `).bind(anonymousReceiptId, electionId, session.id, electionId, session.sessionId),
    db.prepare(`
      INSERT INTO vote_submissions (id, election_id, anonymous_receipt_id, status)
      VALUES (?, ?, ?, 'accepted')
    `).bind(crypto.randomUUID(), electionId, anonymousReceiptId),
    db.prepare(`
      INSERT INTO voter_participation (id, election_id, user_id, position_id)
      SELECT lower(hex(randomblob(16))), ?, ?, p.id
      FROM positions p
      WHERE p.election_id = ?
        AND EXISTS (
          SELECT 1 FROM anonymous_ballot_receipts r
          WHERE r.anonymous_receipt_id = ? AND r.election_id = ?
        )
    `).bind(electionId, session.id, electionId, anonymousReceiptId, electionId),
    ...selections.map(({ positionId, candidateId }) => db.prepare(`
      INSERT INTO ballots (id, election_id, position_id, candidate_id, anonymous_receipt_id)
      VALUES (?, ?, ?, ?, ?)
    `).bind(crypto.randomUUID(), electionId, positionId, candidateId, anonymousReceiptId)),
  ]

  let results
  try {
    results = await db.batch(statements)
  } catch (error) {
    const message = String(error.message)
    if (message.includes('UNIQUE constraint failed') || message.includes('FOREIGN KEY constraint failed')) {
      const currentAuth = await currentSession(request, env)
      if (!currentAuth || currentAuth.sessionId !== session.sessionId || currentAuth.role !== 'student') {
        throw new HttpError(401, 'Your student session is no longer active.')
      }

      const participation = await db.prepare(`
        SELECT 1 AS submitted FROM voter_participation
        WHERE election_id = ? AND user_id = ? LIMIT 1
      `).bind(electionId, session.id).first()
      if (participation) throw new HttpError(409, 'A ballot has already been submitted for this election.')

      const currentElection = await getElection(db, electionId)
      if (!votingWindowOpen(currentElection)) throw new HttpError(409, 'Voting closed before the ballot could be recorded.')
      const currentEligibility = await db.prepare(`
        SELECT eligibility_status AS eligibilityStatus
        FROM voter_eligibility WHERE election_id = ? AND user_id = ?
      `).bind(electionId, session.id).first()
      if (currentEligibility?.eligibilityStatus !== 'eligible') {
        throw new HttpError(403, 'You are no longer eligible to vote in this election.')
      }
    }
    throw error
  }

  const expectedParticipationCount = positions.length
  const successful = results[0]?.meta.changes === 1
    && results[1]?.meta.changes === 1
    && results[2]?.meta.changes === expectedParticipationCount
    && results.slice(3).every((result) => result.meta.changes === 1)
  if (!successful) {
    await db.batch([
      db.prepare('DELETE FROM ballots WHERE anonymous_receipt_id = ?').bind(anonymousReceiptId),
      db.prepare('DELETE FROM vote_submissions WHERE anonymous_receipt_id = ?').bind(anonymousReceiptId),
      db.prepare('DELETE FROM anonymous_ballot_receipts WHERE anonymous_receipt_id = ?').bind(anonymousReceiptId),
      db.prepare('DELETE FROM voter_participation WHERE election_id = ? AND user_id = ?').bind(electionId, session.id),
    ])
    throw new Error('Ballot batch did not write the expected complete set of records.')
  }

  const submission = await db.prepare(`
    SELECT submitted_at AS submittedAt
    FROM vote_submissions WHERE anonymous_receipt_id = ?
  `).bind(anonymousReceiptId).first()
  return json(request, env, {
    accepted: true,
    receipt: { anonymousReceiptId, submittedAt: submission.submittedAt },
    selectionsRecorded: selections.length,
  }, 201)
}

async function calculateElectionTally(db, election) {
  const invalidBallots = await db.prepare(`
    SELECT COUNT(*) AS count
    FROM ballots b
    LEFT JOIN candidates c
      ON c.id = b.candidate_id AND c.election_id = b.election_id
      AND c.position_id = b.position_id AND c.approval_status = 'approved'
    LEFT JOIN anonymous_ballot_receipts r
      ON r.anonymous_receipt_id = b.anonymous_receipt_id AND r.election_id = b.election_id
    LEFT JOIN vote_submissions s
      ON s.anonymous_receipt_id = b.anonymous_receipt_id
      AND s.election_id = b.election_id AND s.status = 'accepted'
    WHERE b.election_id = ?
      AND (c.id IS NULL OR r.anonymous_receipt_id IS NULL OR s.id IS NULL)
  `).bind(election.id).first()
  const invalidSubmissions = await db.prepare(`
    SELECT COUNT(*) AS count
    FROM vote_submissions s
    WHERE s.election_id = ? AND s.status = 'accepted'
      AND (
        NOT EXISTS (
          SELECT 1 FROM ballots b
          WHERE b.election_id = s.election_id
            AND b.anonymous_receipt_id = s.anonymous_receipt_id
        )
        OR EXISTS (
          SELECT 1 FROM positions p
          WHERE p.election_id = s.election_id AND p.is_mandatory = 1
            AND NOT EXISTS (
              SELECT 1 FROM ballots b
              WHERE b.election_id = s.election_id
                AND b.anonymous_receipt_id = s.anonymous_receipt_id
                AND b.position_id = p.id
            )
        )
      )
  `).bind(election.id).first()
  const stats = await db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM voter_eligibility
        WHERE election_id = ? AND eligibility_status = 'eligible') AS eligibleVoters,
      (SELECT COUNT(DISTINCT user_id) FROM voter_participation
        WHERE election_id = ?) AS participatingVoters,
      (SELECT COUNT(*) FROM vote_submissions
        WHERE election_id = ? AND status = 'accepted') AS validBallots,
      (SELECT COUNT(*) FROM voter_participation WHERE election_id = ?) AS participationRows,
      (SELECT COUNT(*) FROM positions WHERE election_id = ?) AS positionCount
  `).bind(election.id, election.id, election.id, election.id, election.id).first()
  if (
    invalidBallots.count > 0
    || invalidSubmissions.count > 0
    || stats.positionCount < 1
    || stats.eligibleVoters < 1
    || stats.participatingVoters !== stats.validBallots
    || stats.participationRows !== stats.participatingVoters * stats.positionCount
    || stats.participatingVoters > stats.eligibleVoters
  ) {
    throw new HttpError(409, 'Tally integrity checks failed. Results cannot be published.')
  }

  const { results: candidateRows } = await db.prepare(`
    SELECT p.id AS positionId, p.position_name AS positionName,
      p.display_order AS displayOrder, c.id AS candidateId,
      c.full_name AS candidateName, COUNT(b.id) AS voteCount
    FROM positions p
    LEFT JOIN candidates c ON c.position_id = p.id
      AND c.election_id = p.election_id AND c.approval_status = 'approved'
    LEFT JOIN ballots b ON b.election_id = p.election_id
      AND b.position_id = p.id AND b.candidate_id = c.id
    WHERE p.election_id = ?
    GROUP BY p.id, p.position_name, p.display_order, c.id, c.full_name
    ORDER BY p.display_order, p.id, c.full_name, c.id
  `).bind(election.id).all()

  const positionMap = new Map()
  for (const row of candidateRows) {
    if (!positionMap.has(row.positionId)) {
      positionMap.set(row.positionId, {
        positionId: row.positionId,
        positionName: row.positionName,
        candidates: [],
      })
    }
    if (row.candidateId) {
      positionMap.get(row.positionId).candidates.push({
        candidateId: row.candidateId,
        candidateName: row.candidateName,
        voteCount: row.voteCount,
      })
    }
  }
  const positions = [...positionMap.values()].map((position) => {
    if (position.candidates.length === 0) {
      throw new HttpError(409, 'A position has no approved candidates. Results cannot be published.')
    }
    const validVotes = position.candidates.reduce((total, candidate) => total + candidate.voteCount, 0)
    if (validVotes > stats.validBallots) {
      throw new HttpError(409, 'Tally integrity checks failed. Results cannot be published.')
    }
    return { ...position, validVotes }
  })
  const turnoutPercent = Math.round((stats.participatingVoters / stats.eligibleVoters) * 1000) / 10
  return {
    version: 1,
    electionId: election.id,
    title: election.title,
    summary: {
      eligibleVoters: stats.eligibleVoters,
      participatingVoters: stats.participatingVoters,
      validBallots: stats.validBallots,
      turnoutPercent,
    },
    positions,
  }
}

async function verifyPublishedResults(db, publication) {
  let snapshot
  try {
    snapshot = JSON.parse(publication.snapshotJson)
  } catch {
    throw new HttpError(503, 'Published result integrity verification failed.')
  }
  if (
    !snapshot || snapshot.version !== 1 || snapshot.electionId !== publication.electionId
    || !snapshot.summary || !Array.isArray(snapshot.positions)
    || snapshot.positions.some((position) => !position || typeof position.positionId !== 'string'
      || !Array.isArray(position.candidates)
      || position.candidates.some((candidate) => !candidate || typeof candidate.candidateId !== 'string'
        || !Number.isInteger(candidate.voteCount) || candidate.voteCount < 0))
    || await sha256(publication.snapshotJson) !== publication.tallyHash
  ) {
    throw new HttpError(503, 'Published result integrity verification failed.')
  }
  const { results: storedRows } = await db.prepare(`
    SELECT position_id AS positionId, candidate_id AS candidateId, vote_count AS voteCount
    FROM election_results WHERE election_id = ?
    ORDER BY position_id, candidate_id
  `).bind(publication.electionId).all()
  const snapshotRows = snapshot.positions
    .flatMap((position) => position.candidates.map((candidate) => ({
      positionId: position.positionId,
      candidateId: candidate.candidateId,
      voteCount: candidate.voteCount,
    })))
    .sort((left, right) => left.positionId.localeCompare(right.positionId) || left.candidateId.localeCompare(right.candidateId))
  if (JSON.stringify(storedRows) !== JSON.stringify(snapshotRows)) {
    throw new HttpError(503, 'Published result integrity verification failed.')
  }
  const publicationAudit = await db.prepare(`
    SELECT details FROM audit_logs
    WHERE action = 'results.published' AND entity_type = 'election'
      AND entity_id = ?
    ORDER BY rowid DESC LIMIT 1
  `).bind(publication.electionId).first()
  let auditDetails
  try {
    auditDetails = publicationAudit ? JSON.parse(publicationAudit.details) : null
  } catch {
    throw new HttpError(503, 'Published result integrity verification failed.')
  }
  if (auditDetails?.tallyHash !== publication.tallyHash) {
    throw new HttpError(503, 'Published result integrity verification failed.')
  }
  return snapshot
}

async function getAdminElectionResults(request, env, electionId) {
  await requireAdministrator(request, env, { full: true })
  const db = env.acusa_election_db
  const election = await getElection(db, electionId)
  if (election.status !== 'closed' && election.status !== 'archived') {
    throw new HttpError(409, 'Results are available only after an election is closed.')
  }
  const publication = await db.prepare(`
    SELECT election_id AS electionId, published_at AS publishedAt,
      tally_hash AS tallyHash, snapshot_json AS snapshotJson
    FROM result_publications WHERE election_id = ?
  `).bind(electionId).first()
  if (publication) {
    const snapshot = await verifyPublishedResults(db, publication)
    return json(request, env, {
      election,
      published: true,
      publishedAt: publication.publishedAt,
      tallyHash: publication.tallyHash,
      snapshot,
    })
  }
  const snapshot = await calculateElectionTally(db, election)
  return json(request, env, {
    election,
    published: false,
    publishedAt: null,
    tallyHash: await sha256(JSON.stringify(snapshot)),
    snapshot,
  })
}

async function publishElectionResults(request, env, electionId) {
  const { administrator } = await requireAdministrator(request, env, { full: true, csrf: true })
  await readJson(request)
  const db = env.acusa_election_db
  const election = await getElection(db, electionId)
  if (election.status !== 'closed' && election.status !== 'archived') {
    throw new HttpError(409, 'Results can be published only after an election is closed.')
  }
  const existing = await db.prepare('SELECT id FROM result_publications WHERE election_id = ?').bind(electionId).first()
  if (existing) throw new HttpError(409, 'Results have already been published for this election.')
  const snapshot = await calculateElectionTally(db, election)
  const snapshotJson = JSON.stringify(snapshot)
  const tallyHash = await sha256(snapshotJson)
  const publishedAt = new Date().toISOString()
  const resultRows = snapshot.positions.flatMap((position) => position.candidates.map((candidate) => ({
    positionId: position.positionId,
    candidateId: candidate.candidateId,
    voteCount: candidate.voteCount,
  })))

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const alreadyPublished = await db.prepare('SELECT id FROM result_publications WHERE election_id = ?').bind(electionId).first()
    if (alreadyPublished) throw new HttpError(409, 'Results have already been published for this election.')
    const auditEntry = await createAuditEntry(db, administrator.id, 'results.published', 'election', electionId, {
      tallyHash,
      validBallots: snapshot.summary.validBallots,
    })
    const statements = [
      insertAuditEntry(db, auditEntry),
      db.prepare(`
        INSERT INTO result_publications (
          id, election_id, published_by, published_at, tally_hash, snapshot_json
        )
        SELECT ?, ?, ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM audit_logs WHERE id = ?)
          AND NOT EXISTS (SELECT 1 FROM result_publications WHERE election_id = ?)
          AND EXISTS (
            SELECT 1 FROM elections
            WHERE id = ? AND status IN ('closed', 'archived')
          )
      `).bind(
        crypto.randomUUID(), electionId, administrator.id, publishedAt, tallyHash, snapshotJson,
        auditEntry.id, electionId, electionId,
      ),
      ...resultRows.map((row) => db.prepare(`
        INSERT INTO election_results (
          id, election_id, position_id, candidate_id, vote_count, published_at
        )
        SELECT ?, ?, ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM result_publications WHERE election_id = ?)
      `).bind(
        crypto.randomUUID(), electionId, row.positionId, row.candidateId,
        row.voteCount, publishedAt, electionId,
      )),
    ]
    let results
    try {
      results = await db.batch(statements)
    } catch (error) {
      if (String(error.message).includes('UNIQUE constraint failed')) {
        throw new HttpError(409, 'Results changed during publication. Refresh and try again.')
      }
      throw error
    }
    if (results[0]?.meta.changes !== 1) continue
    if (results[1]?.meta.changes !== 1 || results.slice(2).some((result) => result.meta.changes !== 1)) {
      throw new Error('The publication batch did not write the complete tally.')
    }
    return json(request, env, {
      published: true,
      publishedAt,
      tallyHash,
      snapshot,
    }, 201)
  }
  throw new HttpError(409, 'Results changed during publication. Refresh and try again.')
}

async function listPublishedResults(request, env) {
  const db = env.acusa_election_db
  const { results: publications } = await db.prepare(`
    SELECT election_id AS electionId, published_at AS publishedAt,
      tally_hash AS tallyHash, snapshot_json AS snapshotJson
    FROM result_publications
    ORDER BY published_at DESC, election_id
    LIMIT 50
  `).all()
  const results = []
  for (const publication of publications) {
    const snapshot = await verifyPublishedResults(db, publication)
    results.push({
      snapshot,
      publishedAt: publication.publishedAt,
      tallyHash: publication.tallyHash,
    })
  }
  return json(request, env, { results })
}

async function listAuditLogs(request, env) {
  await requireAdministrator(request, env, { full: true })
  const db = env.acusa_election_db
  const total = await db.prepare('SELECT COUNT(*) AS count FROM audit_logs').first()
  const { results: entries } = await db.prepare(`
    SELECT id, administrator_id AS administratorId, action,
      entity_type AS entityType, entity_id AS entityId, details,
      previous_hash AS previousHash, integrity_hash AS integrityHash,
      timestamp
    FROM audit_logs ORDER BY rowid DESC LIMIT 100
  `).all()
  const { results: chain } = await db.prepare(`
    SELECT id, administrator_id AS administratorId, action,
      entity_type AS entityType, entity_id AS entityId, details,
      previous_hash AS previousHash, integrity_hash AS integrityHash,
      timestamp
    FROM audit_logs ORDER BY rowid ASC LIMIT 10000
  `).all()
  const complete = total.count <= chain.length
  let previousHash = null
  let valid = true
  for (const entry of chain) {
    if (entry.previousHash !== previousHash || await sha256(auditHashInput(entry)) !== entry.integrityHash) {
      valid = false
      break
    }
    previousHash = entry.integrityHash
  }
  return json(request, env, {
    entries,
    integrity: {
      complete,
      valid: complete ? valid : null,
      checkedEntries: chain.length,
      totalEntries: total.count,
    },
  })
}

async function currentPublicElection(request, env) {
  const election = await env.acusa_election_db.prepare(`
    SELECT id, title, description, start_date AS startDate, end_date AS endDate, status
    FROM elections
    WHERE status IN ('active', 'closed')
    ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, start_date DESC
    LIMIT 1
  `).first()
  return json(request, env, { election })
}

async function publicElectionCandidates(request, env, electionId) {
  const election = await env.acusa_election_db.prepare(`
    SELECT id, title, description, start_date AS startDate, end_date AS endDate, status
    FROM elections WHERE id = ? AND status IN ('active', 'closed')
  `).bind(electionId).first()
  if (!election) throw new HttpError(404, 'Published election not found.')
  const { results } = await env.acusa_election_db.prepare(`
    SELECT p.id AS positionId, p.position_name AS positionName,
      p.description AS positionDescription, p.is_mandatory AS isMandatory,
      p.display_order AS displayOrder, c.id AS candidateId,
      c.full_name AS fullName, c.department, c.level,
      c.photograph_url AS photographUrl, c.manifesto
    FROM positions p
    JOIN candidates c ON c.position_id = p.id AND c.election_id = p.election_id
    WHERE p.election_id = ? AND c.approval_status = 'approved'
    ORDER BY p.display_order, c.full_name
  `).bind(electionId).all()
  return json(request, env, { election, candidates: results })
}

async function listRegistrationRequests(request, env, session) {
  const permission = await env.acusa_election_db.prepare(`
    SELECT permission_level AS permissionLevel
    FROM administrators WHERE user_id = ?
  `).bind(session.id).first()
  if (!permission || permission.permissionLevel !== 'full') {
    throw new HttpError(403, 'Full administrator permission is required to review account requests.')
  }

  const filter = new URL(request.url).searchParams.get('status') || 'pending'
  if (!['pending', 'approved', 'rejected', 'all'].includes(filter)) {
    throw new HttpError(400, 'Invalid registration request filter.')
  }
  const { results } = await env.acusa_election_db.prepare(`
    SELECT u.id, u.first_name AS firstName, u.last_name AS lastName,
      u.matric_number AS matricNumber, u.email, u.department, u.level,
      u.created_at AS submittedAt, u.verification_status AS status
    FROM users u
    WHERE u.role = 'student'
      AND (? = 'all' OR u.verification_status = ?)
    ORDER BY u.created_at DESC
    LIMIT 200
  `).bind(filter, filter).all()
  return json(request, env, { requests: results })
}

async function reviewRegistration(request, env, session, userId) {
  const admin = await env.acusa_election_db.prepare(`
    SELECT id, permission_level AS permissionLevel
    FROM administrators WHERE user_id = ?
  `).bind(session.id).first()
  if (!admin || admin.permissionLevel !== 'full') {
    throw new HttpError(403, 'Full administrator permission is required to review account requests.')
  }
  await requireCsrf(request, session)
  const body = await readJson(request)
  if (body.decision !== 'approved' && body.decision !== 'rejected') {
    throw new HttpError(400, 'Decision must be approved or rejected.')
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : null
  const accountStatus = body.decision === 'approved' ? 'active' : 'disabled'
  const results = await env.acusa_election_db.batch([
    env.acusa_election_db.prepare(`
      UPDATE users
      SET verification_status = ?, account_status = ?
      WHERE id = ? AND role = 'student' AND verification_status = 'pending'
    `).bind(body.decision, accountStatus, userId),
    env.acusa_election_db.prepare(`
      INSERT INTO registration_reviews (id, user_id, administrator_id, decision, reason)
      SELECT ?, ?, ?, ?, ? WHERE changes() = 1
    `).bind(crypto.randomUUID(), userId, admin.id, body.decision, reason),
  ])
  if (results[0].meta.changes !== 1) {
    throw new HttpError(409, 'This registration request is no longer pending.')
  }
  await appendAuditLog(env.acusa_election_db, admin.id, 'registration.reviewed', 'registration', userId, {
    decision: body.decision,
  })
  const requestRecord = await env.acusa_election_db.prepare(`
    SELECT id, first_name AS firstName, last_name AS lastName,
      matric_number AS matricNumber, email, department, level,
      created_at AS submittedAt, verification_status AS status
    FROM users WHERE id = ?
  `).bind(userId).first()
  return json(request, env, { request: requestRecord })
}

async function route(request, env) {
  const url = new URL(request.url)
  const db = env.acusa_election_db

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request, env) })
  if (request.method === 'GET' && url.pathname === '/api/health') {
    return json(request, env, { status: 'ok', service: 'ACUSA Election API', environment: env.ENVIRONMENT || 'development' })
  }
  if (request.method === 'GET' && url.pathname === '/api') {
    return json(request, env, { name: 'ACUSA Election REST API', version: '1.0.0', status: 'authentication' })
  }
  if (request.method === 'GET' && url.pathname === '/api/auth/bootstrap-status') return bootstrapStatus(request, env)
  if (request.method === 'POST' && url.pathname === '/api/auth/register') return registerStudent(request, env)
  if (request.method === 'POST' && url.pathname === '/api/auth/login') return login(request, env)
  if (request.method === 'POST' && url.pathname === '/api/auth/bootstrap-admin') return bootstrapAdmin(request, env)
  if (request.method === 'GET' && url.pathname === '/api/public/elections/current') return currentPublicElection(request, env)
  if (request.method === 'GET' && url.pathname === '/api/public/results') return listPublishedResults(request, env)
  if (request.method === 'GET' && url.pathname === '/api/student/ballot/current') return getStudentBallot(request, env)
  if (request.method === 'POST' && url.pathname === '/api/student/ballot') return submitStudentBallot(request, env)
  const publicCandidatesMatch = /^\/api\/public\/elections\/([0-9a-f-]{36})\/candidates$/i.exec(url.pathname)
  if (request.method === 'GET' && publicCandidatesMatch) {
    return publicElectionCandidates(request, env, publicCandidatesMatch[1])
  }

  if (request.method === 'GET' && url.pathname === '/api/admin/elections') return listElections(request, env)
  if (request.method === 'POST' && url.pathname === '/api/admin/elections') return createElection(request, env)
  if (request.method === 'GET' && url.pathname === '/api/admin/audit-logs') return listAuditLogs(request, env)
  const electionStatusMatch = /^\/api\/admin\/elections\/([0-9a-f-]{36})\/status$/i.exec(url.pathname)
  if (request.method === 'POST' && electionStatusMatch) return changeElectionStatus(request, env, electionStatusMatch[1])
  const electionResultsMatch = /^\/api\/admin\/elections\/([0-9a-f-]{36})\/results$/i.exec(url.pathname)
  if (request.method === 'GET' && electionResultsMatch) return getAdminElectionResults(request, env, electionResultsMatch[1])
  const publishResultsMatch = /^\/api\/admin\/elections\/([0-9a-f-]{36})\/results\/publish$/i.exec(url.pathname)
  if (request.method === 'POST' && publishResultsMatch) return publishElectionResults(request, env, publishResultsMatch[1])
  const electionPositionsMatch = /^\/api\/admin\/elections\/([0-9a-f-]{36})\/positions$/i.exec(url.pathname)
  if (request.method === 'GET' && electionPositionsMatch) return listPositions(request, env, electionPositionsMatch[1])
  if (request.method === 'POST' && electionPositionsMatch) return createPosition(request, env, electionPositionsMatch[1])
  const electionCandidatesMatch = /^\/api\/admin\/elections\/([0-9a-f-]{36})\/candidates$/i.exec(url.pathname)
  if (request.method === 'GET' && electionCandidatesMatch) return listCandidates(request, env, electionCandidatesMatch[1])
  if (request.method === 'POST' && electionCandidatesMatch) return createCandidate(request, env, electionCandidatesMatch[1])
  const electionVotersMatch = /^\/api\/admin\/elections\/([0-9a-f-]{36})\/voters$/i.exec(url.pathname)
  if (request.method === 'GET' && electionVotersMatch) return listElectionVoters(request, env, electionVotersMatch[1])
  if (request.method === 'POST' && electionVotersMatch) return updateElectionVoters(request, env, electionVotersMatch[1])
  const electionMatch = /^\/api\/admin\/elections\/([0-9a-f-]{36})$/i.exec(url.pathname)
  if (request.method === 'PATCH' && electionMatch) return updateElection(request, env, electionMatch[1])
  const positionMatch = /^\/api\/admin\/positions\/([0-9a-f-]{36})$/i.exec(url.pathname)
  if (request.method === 'PATCH' && positionMatch) return updatePosition(request, env, positionMatch[1])
  if (request.method === 'DELETE' && positionMatch) return deletePosition(request, env, positionMatch[1])
  const candidateReviewMatch = /^\/api\/admin\/candidates\/([0-9a-f-]{36})\/review$/i.exec(url.pathname)
  if (request.method === 'POST' && candidateReviewMatch) return reviewCandidate(request, env, candidateReviewMatch[1])

  if (request.method === 'GET' && url.pathname === '/api/auth/me') {
    const session = await currentSession(request, env)
    if (!session) throw new HttpError(401, 'Sign-in is required.')
    return json(request, env, { user: publicUser(session) })
  }

  if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
    const session = await currentSession(request, env)
    if (session) {
      await requireCsrf(request, session)
      await db.prepare('UPDATE sessions SET revoked_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE id = ? AND revoked_at IS NULL').bind(session.sessionId).run()
    }
    return clearSessionCookies(json(request, env, { signedOut: true }))
  }

  if (request.method === 'GET' && url.pathname === '/api/admin/registration-requests') {
    const session = await currentSession(request, env)
    if (!session || (session.role !== 'admin' && session.role !== 'super_admin')) {
      throw new HttpError(401, 'Administrator sign-in is required.')
    }
    return listRegistrationRequests(request, env, session)
  }

  const reviewMatch = /^\/api\/admin\/registration-requests\/([0-9a-f-]{36})\/review$/i.exec(url.pathname)
  if (request.method === 'POST' && reviewMatch) {
    const session = await currentSession(request, env)
    if (!session || (session.role !== 'admin' && session.role !== 'super_admin')) {
      throw new HttpError(401, 'Administrator sign-in is required.')
    }
    return reviewRegistration(request, env, session, reviewMatch[1])
  }

  throw new HttpError(404, 'Not found.')
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin')
    const allowedOrigin = env.CORS_ORIGIN || 'http://localhost:5173'
    if (origin && origin !== allowedOrigin) {
      return new Response(JSON.stringify({ error: 'Origin is not allowed.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      })
    }
    try {
      return await route(request, env)
    } catch (error) {
      if (error instanceof HttpError) return json(request, env, { error: error.message }, error.status)
      console.error('Unhandled API error', error)
      return json(request, env, { error: 'The request could not be completed.' }, 500)
    }
  },
}
