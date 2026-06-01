import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const rootDir = resolve(__dirname, '..')
const port = Number(process.env.PORT || 3001)
const dataDir = join(rootDir, 'data')
const banksDir = join(dataDir, 'banks')
const dbPath = join(dataDir, 'acpbuddy.db')

mkdirSync(dataDir, { recursive: true })

const db = new DatabaseSync(dbPath)
db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    phone TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    device_id TEXT NOT NULL,
    user_agent TEXT,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    last_active_at INTEGER NOT NULL,
    terminated_at INTEGER,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS answers (
    user_id TEXT NOT NULL,
    exam_id TEXT NOT NULL,
    paper_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    selected_json TEXT NOT NULL,
    correct INTEGER NOT NULL,
    answered_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, exam_id, paper_id, question_id)
  );

  CREATE TABLE IF NOT EXISTS wrong_items (
    user_id TEXT NOT NULL,
    exam_id TEXT NOT NULL,
    paper_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    user_answer_json TEXT NOT NULL,
    added_at INTEGER NOT NULL,
    resolved_at INTEGER,
    PRIMARY KEY (user_id, exam_id, paper_id, question_id)
  );

  CREATE TABLE IF NOT EXISTS bookmarks (
    user_id TEXT NOT NULL,
    exam_id TEXT NOT NULL,
    paper_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, exam_id, paper_id, question_id)
  );

  CREATE TABLE IF NOT EXISTS history (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    exam_id TEXT NOT NULL,
    paper_id TEXT NOT NULL,
    total INTEGER NOT NULL,
    correct INTEGER NOT NULL,
    wrong INTEGER NOT NULL,
    unanswered INTEGER NOT NULL,
    score INTEGER NOT NULL,
    scored_at INTEGER NOT NULL
  );
`)
ensureColumn('users', 'password_hash', 'TEXT')
ensureColumn('users', 'role', "TEXT NOT NULL DEFAULT 'user'")
ensureColumn('users', 'updated_at', 'INTEGER NOT NULL DEFAULT 0')
ensureColumn('users', 'nickname', 'TEXT')
ensureColumn('sessions', 'terminated_at', 'INTEGER')
ensureColumn('history', 'exam_id', "TEXT NOT NULL DEFAULT 'llm-acp'")
ensureColumn('history', 'paper_id', 'TEXT')
ensureColumn('history', 'score', 'INTEGER NOT NULL DEFAULT 0')
ensureColumn('history', 'detail_json', 'TEXT')

// Migrate: backfill paper_id from paper_name for old records
try {
  db.exec("UPDATE history SET paper_id = paper_name WHERE (paper_id IS NULL OR paper_id = '') AND paper_name IS NOT NULL")
} catch { /* paper_name may not exist either */ }

const bankCache = loadBanks()

// Seed default admin user
const DEFAULT_ADMIN_PHONE = '18620028827'
function seedAdmin() {
  const existing = db.prepare('SELECT * FROM users WHERE phone = ?').get(DEFAULT_ADMIN_PHONE)
  if (existing) {
    if (existing.role !== 'admin') {
      db.prepare('UPDATE users SET role = ? WHERE phone = ?').run('admin', DEFAULT_ADMIN_PHONE)
      console.log('Updated admin role for:', DEFAULT_ADMIN_PHONE)
    }
    if (!existing.nickname) {
      db.prepare('UPDATE users SET nickname = ? WHERE phone = ?').run('管理员', DEFAULT_ADMIN_PHONE)
    }
    return
  }
  const createdAt = now()
  const user = {
    id: createId('user'),
    phone: DEFAULT_ADMIN_PHONE,
    passwordHash: hashPassword('admin123'),
    role: 'admin',
    nickname: '管理员'
  }
  db.prepare(`
    INSERT INTO users (id, phone, password, password_hash, role, nickname, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(user.id, user.phone, user.passwordHash, user.passwordHash, user.role, user.nickname, createdAt, createdAt)
  console.log('Seeded admin user:', DEFAULT_ADMIN_PHONE)
}
seedAdmin()

function ensureColumn(tableName, columnName, definition) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all()
  if (columns.some((column) => column.name === columnName)) return
  db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`)
}

function hasColumn(tableName, columnName) {
  return db.prepare(`PRAGMA table_info(${tableName})`).all()
    .some((column) => column.name === columnName)
}

function now() {
  return Math.floor(Date.now() / 1000)
}

function createId(prefix) {
  return `${prefix}_${randomBytes(12).toString('hex')}`
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `scrypt:${salt}:${hash}`
}

function verifyPassword(password, stored) {
  const [, salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const candidate = scryptSync(password, salt, 64)
  const expected = Buffer.from(hash, 'hex')
  return expected.length === candidate.length && timingSafeEqual(expected, candidate)
}

function normalizePhone(phone) {
  return String(phone || '').replace(/\s/g, '')
}

function assertPhone(phone) {
  if (!/^1[3-9]\d{9}$/.test(phone)) {
    throw httpError(400, '请输入有效的手机号')
  }
}

function assertPassword(password) {
  if (typeof password !== 'string' || password.length < 6) {
    throw httpError(400, '密码至少需要 6 位')
  }
}

function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

function loadBanks() {
  if (!existsSync(banksDir)) return new Map()
  const banks = new Map()
  const bankIds = readdirSync(banksDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)

  for (const bankId of bankIds) {
    const bankDir = join(banksDir, bankId)
    const manifestPath = join(bankDir, 'manifest.json')
    const questionsPath = join(bankDir, 'questions.json')
    if (!existsSync(manifestPath) || !existsSync(questionsPath)) continue

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const rawQuestions = JSON.parse(readFileSync(questionsPath, 'utf8'))
    const questions = rawQuestions.map((question) => normalizeQuestion(question, manifest.examId))
    const papers = buildPapers(questions)

    banks.set(manifest.examId, {
      manifest,
      questions,
      papers
    })
  }

  return banks
}

function normalizeQuestion(question, examId) {
  const source = String(question.source || '未分组.md')
  const paperId = source.replace(/\.md$/i, '')
  const options = Array.isArray(question.options)
    ? question.options.map((option, index) => {
        if (typeof option === 'string') {
          return { key: String.fromCharCode(65 + index), text: option }
        }

        return {
          key: String(option.key || String.fromCharCode(65 + index)),
          text: String(option.text || '')
        }
      })
    : []

  return {
    id: String(question.id),
    examId,
    paperId,
    source,
    type: question.type === 'multiple' ? 'multiple' : 'single',
    question: String(question.question || ''),
    options,
    answer: normalizeAnswer(question.answer),
    answerText: question.answer_text ? String(question.answer_text) : ''
  }
}

function normalizeAnswer(answer) {
  const value = String(answer || '').trim()
  if (!value) return []
  return value.includes(',')
    ? value.split(',').map((item) => item.trim()).filter(Boolean)
    : value.split('').map((item) => item.trim()).filter(Boolean)
}

function buildPapers(questions) {
  const papers = new Map()

  for (const question of questions) {
    if (!papers.has(question.paperId)) {
      papers.set(question.paperId, {
        id: question.paperId,
        name: question.paperId,
        source: question.source,
        section: question.source.startsWith('专项训练_') ? 'special' : 'mock',
        total: 0,
        single: 0,
        multiple: 0
      })
    }

    const paper = papers.get(question.paperId)
    paper.total += 1
    paper[question.type] += 1
  }

  return Array.from(papers.values())
}

function getBank(examId) {
  const bank = bankCache.get(examId)
  if (!bank) throw httpError(404, '题库不存在')
  return bank
}

function findQuestion(examId, paperId, questionId) {
  const bank = getBank(examId)
  const question = bank.questions.find((item) => item.paperId === paperId && item.id === String(questionId))
  if (!question) throw httpError(404, '题目不存在')
  return question
}

function isCorrectAnswer(selected, answer) {
  const normalize = (items) => [...items].map(String).sort().join(',')
  return normalize(selected) === normalize(answer)
}

function publicUser(user) {
  return {
    id: user.id,
    phone: user.phone,
    nickname: user.nickname || '',
    role: user.role,
    createdAt: user.created_at
  }
}

function formatQuestion(q) {
  return {
    id: q.id,
    examId: q.examId,
    paperId: q.paperId,
    question: q.question,
    options: q.options,
    answer: q.answer,
    answerText: q.answer_text || q.answerText,
    source: q.source,
    type: q.type
  }
}

async function readJson(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  if (chunks.length === 0) return {}

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw httpError(400, '请求体不是有效的 JSON')
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  })
  res.end(JSON.stringify(body))
}

function sendOk(res, data) {
  sendJson(res, 200, { success: true, data })
}

function sendCreated(res, data) {
  sendJson(res, 201, { success: true, data })
}

function sendNoContent(res) {
  res.writeHead(204)
  res.end()
}

function isAdminUser(user) {
  return user && user.role === 'admin'
}

function parseBearer(req) {
  const header = req.headers.authorization || ''
  const match = header.match(/^Bearer\s+(.+)$/i)
  return match?.[1] || ''
}

function getDeviceId(req) {
  return String(req.headers['x-device-id'] || 'unknown-device')
}

function requireAuth(req) {
  const token = parseBearer(req)
  if (!token) throw httpError(401, '请先登录')

  const tokenHash = hashToken(token)
  const row = db.prepare(`
    SELECT sessions.*, users.phone, users.nickname, users.role, users.created_at AS user_created_at
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ?
  `).get(tokenHash)

  if (!row) {
    throw httpError(401, '登录已失效，请重新登录')
  }

  if (row.expires_at < now()) {
    throw httpError(401, '登录已过期，请重新登录')
  }

  if (row.terminated_at) {
    throw httpError(401, '您的账号已在其他设备上登录，已被强制下线')
  }

  db.prepare('UPDATE sessions SET last_active_at = ? WHERE id = ?').run(now(), row.id)

  return {
    sessionId: row.id,
    token,
    user: {
      id: row.user_id,
      phone: row.phone,
      nickname: row.nickname || '',
      role: row.role,
      created_at: row.user_created_at
    }
  }
}

function createSession(userId, req) {
  const token = randomBytes(32).toString('base64url')
  const createdAt = now()
  const expiresAt = createdAt + 60 * 60 * 24 * 30

  db.prepare('UPDATE sessions SET terminated_at = ? WHERE user_id = ?').run(createdAt, userId)
  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, device_id, user_agent, expires_at, created_at, last_active_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    createId('session'),
    userId,
    hashToken(token),
    getDeviceId(req),
    String(req.headers['user-agent'] || ''),
    expiresAt,
    createdAt,
    createdAt
  )

  return token
}

function getPaperProgress(userId, examId, paperId) {
  const rows = db.prepare(`
    SELECT question_id, selected_json, correct, answered_at
    FROM answers
    WHERE user_id = ? AND exam_id = ? AND paper_id = ?
  `).all(userId, examId, paperId)

  return Object.fromEntries(rows.map((row) => [
    row.question_id,
    {
      questionId: row.question_id,
      selected: JSON.parse(row.selected_json),
      correct: Boolean(row.correct),
      answered: true,
      answeredAt: row.answered_at
    }
  ]))
}

function withPaperStats(papers, userId, examId) {
  const rows = db.prepare(`
    SELECT paper_id, COUNT(*) AS answered, SUM(correct) AS correct
    FROM answers
    WHERE user_id = ? AND exam_id = ?
    GROUP BY paper_id
  `).all(userId, examId)

  const stats = new Map(rows.map((row) => [row.paper_id, row]))

  return papers.map((paper) => {
    const stat = stats.get(paper.id)
    const answered = Number(stat?.answered || 0)
    const correct = Number(stat?.correct || 0)
    const wrong = Math.max(answered - correct, 0)

    return {
      ...paper,
      answered,
      correct,
      wrong,
      status: answered === 0 ? 'not_started' : answered >= paper.total ? 'completed' : 'in_progress'
    }
  })
}

async function handleApi(req, res, url) {
  const method = req.method || 'GET'
  const segments = url.pathname.split('/').filter(Boolean)

  if (method === 'POST' && url.pathname === '/api/auth/register') {
    // Only admins can register new users (or first user when no users exist)
    const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt
    if (userCount > 0) {
      const auth = requireAuth(req)
      if (!isAdminUser(auth.user)) {
        throw httpError(403, '仅管理员可创建用户')
      }
    }

    const body = await readJson(req)
    const phone = normalizePhone(body.phone)
    const password = String(body.password || '')
    assertPhone(phone)
    assertPassword(password)

    const createdAt = now()
    const user = {
      id: createId('user'),
      phone,
      passwordHash: hashPassword(password),
      role: 'user'
    }

    try {
      if (hasColumn('users', 'password')) {
        db.prepare(`
          INSERT INTO users (id, phone, password, password_hash, role, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(user.id, user.phone, user.passwordHash, user.passwordHash, user.role, createdAt, createdAt)
      } else {
        db.prepare(`
          INSERT INTO users (id, phone, password_hash, role, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(user.id, user.phone, user.passwordHash, user.role, createdAt, createdAt)
      }
    } catch (error) {
      if (!String(error.message || '').includes('UNIQUE')) {
        console.error('Failed to create user:', error)
        throw httpError(500, '创建用户失败')
      }
      throw httpError(409, '该手机号已注册')
    }

    const token = createSession(user.id, req)
    sendCreated(res, { token, user: { id: user.id, phone: user.phone, role: user.role, createdAt } })
    return
  }

  if (method === 'POST' && url.pathname === '/api/auth/login') {
    const body = await readJson(req)
    const phone = normalizePhone(body.phone)
    const password = String(body.password || '')
    assertPhone(phone)
    assertPassword(password)

    const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone)
    const storedPassword = user?.password_hash || user?.password
    if (!user || !storedPassword || !verifyPassword(password, storedPassword)) {
      throw httpError(401, '手机号或密码错误')
    }

    const token = createSession(user.id, req)
    sendOk(res, { token, user: publicUser(user) })
    return
  }

  const auth = requireAuth(req)

  if (method === 'POST' && url.pathname === '/api/auth/logout') {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(auth.sessionId)
    sendNoContent(res)
    return
  }

  if (method === 'GET' && url.pathname === '/api/auth/me') {
    sendOk(res, { user: publicUser(auth.user) })
    return
  }

  if (method === 'GET' && url.pathname === '/api/exams') {
    sendOk(res, Array.from(bankCache.values()).map((bank) => bank.manifest))
    return
  }

  if (method === 'GET' && segments[0] === 'api' && segments[1] === 'exams' && segments[3] === 'papers') {
    const examId = decodeURIComponent(segments[2])
    const bank = getBank(examId)
    sendOk(res, withPaperStats(bank.papers, auth.user.id, examId))
    return
  }

  if (method === 'GET' && segments[0] === 'api' && segments[1] === 'exams' && segments[3] === 'questions') {
    const examId = decodeURIComponent(segments[2])
    const paperId = url.searchParams.get('paperId')
    const bank = getBank(examId)
    const questions = paperId
      ? bank.questions.filter((question) => question.paperId === paperId)
      : bank.questions
    sendOk(res, questions.map(formatQuestion))
    return
  }

  if (method === 'GET' && url.pathname === '/api/progress') {
    const examId = url.searchParams.get('examId') || ''
    const paperId = url.searchParams.get('paperId') || ''
    sendOk(res, getPaperProgress(auth.user.id, examId, paperId))
    return
  }

  if (method === 'POST' && url.pathname === '/api/progress/answer') {
    const body = await readJson(req)
    const examId = String(body.examId || '')
    const paperId = String(body.paperId || '')
    const questionId = String(body.questionId || '')
    const selected = Array.isArray(body.selected) ? body.selected.map(String) : []
    const question = findQuestion(examId, paperId, questionId)
    const correct = isCorrectAnswer(selected, question.answer)
    const answeredAt = now()

    db.prepare(`
      INSERT INTO answers (user_id, exam_id, paper_id, question_id, selected_json, correct, answered_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, exam_id, paper_id, question_id) DO UPDATE SET
        selected_json = excluded.selected_json,
        correct = excluded.correct,
        answered_at = excluded.answered_at
    `).run(auth.user.id, examId, paperId, questionId, JSON.stringify(selected), correct ? 1 : 0, answeredAt)

    if (correct) {
      db.prepare(`
        UPDATE wrong_items SET resolved_at = ?
        WHERE user_id = ? AND exam_id = ? AND paper_id = ? AND question_id = ?
      `).run(answeredAt, auth.user.id, examId, paperId, questionId)
    } else {
      db.prepare(`
        INSERT INTO wrong_items (user_id, exam_id, paper_id, question_id, user_answer_json, added_at, resolved_at)
        VALUES (?, ?, ?, ?, ?, ?, NULL)
        ON CONFLICT(user_id, exam_id, paper_id, question_id) DO UPDATE SET
          user_answer_json = excluded.user_answer_json,
          added_at = excluded.added_at,
          resolved_at = NULL
      `).run(auth.user.id, examId, paperId, questionId, JSON.stringify(selected), answeredAt)
    }

    sendOk(res, { questionId, selected, correct, answer: question.answer, answerText: question.answer_text || question.answerText })
    return
  }

  if (method === 'POST' && url.pathname === '/api/progress/bookmark') {
    const body = await readJson(req)
    const examId = String(body.examId || '')
    const paperId = String(body.paperId || '')
    const questionId = String(body.questionId || '')
    const bookmarked = Boolean(body.bookmarked)
    findQuestion(examId, paperId, questionId)

    if (bookmarked) {
      db.prepare(`
        INSERT OR IGNORE INTO bookmarks (user_id, exam_id, paper_id, question_id, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(auth.user.id, examId, paperId, questionId, now())
    } else {
      db.prepare(`
        DELETE FROM bookmarks
        WHERE user_id = ? AND exam_id = ? AND paper_id = ? AND question_id = ?
      `).run(auth.user.id, examId, paperId, questionId)
    }

    sendOk(res, { questionId, bookmarked })
    return
  }

  if (method === 'POST' && url.pathname === '/api/progress/finish-paper') {
    const body = await readJson(req)
    const examId = String(body.examId || '')
    const paperId = String(body.paperId || '')
    const bank = getBank(examId)
    const total = bank.questions.filter((question) => question.paperId === paperId).length
    const row = db.prepare(`
      SELECT COUNT(*) AS answered, SUM(correct) AS correct
      FROM answers
      WHERE user_id = ? AND exam_id = ? AND paper_id = ?
    `).get(auth.user.id, examId, paperId)
    const answered = Number(row?.answered || 0)
    const correct = Number(row?.correct || 0)
    const wrong = Math.max(answered - correct, 0)
    const unanswered = Math.max(total - answered, 0)
    const score = total > 0 ? Math.round((correct / total) * 100) : 0
    const scoredAt = now()
    const history = { id: createId('history'), examId, paperId, total, correct, wrong, unanswered, score, scoredAt }

    // Capture per-question answer details before clearing
    const answerRows = db.prepare(`
      SELECT question_id, selected_json, correct FROM answers
      WHERE user_id = ? AND exam_id = ? AND paper_id = ?
    `).all(auth.user.id, examId, paperId)
    const detail = Object.fromEntries(answerRows.map((r) => [
      r.question_id,
      { selected: JSON.parse(r.selected_json), correct: Boolean(r.correct) }
    ]))

    db.prepare(`
      INSERT INTO history (id, user_id, paper_name, exam_id, paper_id, total, correct, wrong, unanswered, score, scored_at, detail_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(history.id, auth.user.id, paperId, examId, paperId, total, correct, wrong, unanswered, score, scoredAt, JSON.stringify(detail))

    // Clear answers to reset paper to not_started
    db.prepare(`
      DELETE FROM answers
      WHERE user_id = ? AND exam_id = ? AND paper_id = ?
    `).run(auth.user.id, examId, paperId)

    sendOk(res, history)
    return
  }

  if (method === 'GET' && url.pathname === '/api/wrong') {
    const examId = url.searchParams.get('examId') || 'llm-acp'
    const bank = getBank(examId)
    const rows = db.prepare(`
      SELECT * FROM wrong_items
      WHERE user_id = ? AND exam_id = ? AND resolved_at IS NULL
      ORDER BY added_at DESC
    `).all(auth.user.id, examId)

    const items = rows.map((row) => {
      const question = bank.questions.find((item) => item.paperId === row.paper_id && item.id === row.question_id)
      return question ? {
        ...formatQuestion(question),
        userAnswer: JSON.parse(row.user_answer_json),
        addedAt: row.added_at
      } : null
    }).filter(Boolean)

    sendOk(res, items)
    return
  }

  if (method === 'POST' && url.pathname === '/api/wrong/remove') {
    const body = await readJson(req)
    db.prepare(`
      UPDATE wrong_items SET resolved_at = ?
      WHERE user_id = ? AND exam_id = ? AND paper_id = ? AND question_id = ?
    `).run(now(), auth.user.id, String(body.examId || ''), String(body.paperId || ''), String(body.questionId || ''))
    sendOk(res, { removed: true })
    return
  }

  if (method === 'GET' && url.pathname === '/api/history') {
    const rows = db.prepare(`
      SELECT * FROM history
      WHERE user_id = ?
      ORDER BY scored_at DESC
      LIMIT 100
    `).all(auth.user.id)

    const bank = getBank('llm-acp')
    sendOk(res, rows.map((row) => {
      const paper = bank.papers.find((p) => p.id === row.paper_id)
      let detail = null
      if (row.detail_json) {
        try { detail = JSON.parse(row.detail_json) } catch { /* ignore parse errors */ }
      }
      return {
        id: row.id,
        examId: row.exam_id,
        paperId: row.paper_id,
        paperName: paper ? paper.name : row.paper_id,
        total: row.total,
        correct: row.correct,
        wrong: row.wrong,
        unanswered: row.unanswered,
        score: row.score,
        scoredAt: row.scored_at,
        detail
      }
    }))
    return
  }

  // ── Admin: list users ──
  if (method === 'GET' && url.pathname === '/api/admin/users') {
    if (!isAdminUser(auth.user)) throw httpError(403, '仅管理员可访问')
    const users = db.prepare('SELECT id, phone, nickname, role, created_at, updated_at FROM users ORDER BY created_at DESC').all()
    sendOk(res, users.map((u) => ({
      id: u.id, phone: u.phone, nickname: u.nickname || '', role: u.role,
      active: u.role !== 'disabled',
      createdAt: u.created_at, updatedAt: u.updated_at
    })))
    return
  }

  // ── Admin: create user ──
  if (method === 'POST' && url.pathname === '/api/admin/users') {
    if (!isAdminUser(auth.user)) throw httpError(403, '仅管理员可创建用户')
    const body = await readJson(req)
    const phone = normalizePhone(body.phone)
    const password = String(body.password || '123456')
    const nickname = String(body.nickname || '')
    assertPhone(phone)
    assertPassword(password)
    const createdAt = now()
    try {
      db.prepare('INSERT INTO users (id, phone, password, password_hash, role, nickname, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(createId('user'), phone, hashPassword(password), hashPassword(password), 'user', nickname, createdAt, createdAt)
      sendOk(res, { phone, created: true })
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE')) throw httpError(409, '该手机号已存在')
      throw err
    }
    return
  }

  // ── Admin: reset user password ──
  if (method === 'POST' && url.pathname === '/api/admin/users/reset-password') {
    if (!isAdminUser(auth.user)) throw httpError(403, '仅管理员可操作')
    const body = await readJson(req)
    const phone = normalizePhone(body.phone)
    const password = String(body.password || '')
    assertPhone(phone)
    assertPassword(password)
    const target = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone)
    if (!target) throw httpError(404, '用户不存在')
    const pwHash = hashPassword(password)
    db.prepare('UPDATE users SET password = ?, password_hash = ?, updated_at = ? WHERE phone = ?')
      .run(pwHash, pwHash, now(), phone)
    // Terminate all sessions to force re-login
    db.prepare('UPDATE sessions SET terminated_at = ? WHERE user_id = ?').run(now(), target.id)
    sendOk(res, { phone, reset: true })
    return
  }

  // ── Admin: toggle user active/disabled ──
  if (method === 'POST' && url.pathname === '/api/admin/users/toggle') {
    if (!isAdminUser(auth.user)) throw httpError(403, '仅管理员可操作')
    const body = await readJson(req)
    const phone = normalizePhone(body.phone)
    const target = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone)
    if (!target) throw httpError(404, '用户不存在')
    if (target.phone === DEFAULT_ADMIN_PHONE) throw httpError(400, '不能停用默认管理员')
    const newRole = target.role === 'disabled' ? 'user' : 'disabled'
    db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE phone = ?').run(newRole, now(), phone)
    if (newRole === 'disabled') {
      db.prepare('UPDATE sessions SET terminated_at = ? WHERE user_id = ?').run(now(), target.id)
    }
    sendOk(res, { phone, active: newRole !== 'disabled' })
    return
  }

  throw httpError(404, '接口不存在')
}

function serveStatic(req, res, url) {
  const distDir = join(rootDir, 'dist')
  const pathname = url.pathname === '/' ? '/index.html' : url.pathname
  const filePath = resolve(distDir, `.${pathname}`)

  if (!filePath.startsWith(distDir) || !existsSync(filePath)) {
    const fallback = join(distDir, 'index.html')
    if (!existsSync(fallback)) throw httpError(404, '页面不存在')
    return sendFile(res, fallback)
  }

  sendFile(res, filePath)
}

function sendFile(res, filePath) {
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml'
  }

  res.writeHead(200, {
    'Content-Type': types[extname(filePath)] || 'application/octet-stream'
  })
  res.end(readFileSync(filePath))
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)

  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url)
      return
    }

    serveStatic(req, res, url)
  } catch (error) {
    const status = error.status || 500
    const message = status >= 500 ? 'Internal server error' : error.message
    if (status >= 500) console.error(error)
    sendJson(res, status, { success: false, error: message })
  }
})

server.listen(port, () => {
  console.log(`ACPBuddy API listening on http://localhost:${port}`)
})
