'use strict';
/* 初色智校 · 后端服务（Node 零依赖 + JSON 文件存储）
   启动： node server/server.js   → http://localhost:8088
   M1：6 集合 CRUD + 权限 401/403。
   M2：报名/考勤/补课/转班/退费，业务逻辑全部复用 ../business.js（与前端本地 mock 同一口径）。 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const permissions = require('../permissions.js');
const business = require('../business.js');
const { createUploadTicket, supportsMediaType } = require('./obs-upload.js');
const aiDemo = require('./ai-demo.js');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.resolve(ROOT, process.env.CHUSE_DATA_DIR || 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = process.env.PORT ? Number(process.env.PORT) : 8088;

const DEFAULT_DICT = {
  subject: [
    { value: 'host', label: '小主持' }, { value: 'art', label: '美术' },
    { value: 'dance', label: '中国舞' }, { value: 'latin', label: '拉丁舞' },
    { value: 'street', label: '街舞' }, { value: 'calligraphy', label: '书法' }
  ],
  classStatus: [{ value: 'enrolling', label: '招生中' }, { value: 'ongoing', label: '在读' }, { value: 'closed', label: '结班' }],
  attendanceStatus: [{ value: 'present', label: '正常' }, { value: 'leave', label: '请假' }, { value: 'absent', label: '缺课' }, { value: 'makeup', label: '补课' }],
  role: [
    { value: 'admin', label: '超级管理员' }, { value: 'academic', label: '教务管理' },
    { value: 'counselor', label: '前台顾问' }, { value: 'finance', label: '财务' },
    { value: 'teacher', label: '教师' }, { value: 'subject_lead', label: '科目负责人' }
  ]
};

const PERM_OF = { campuses: 'system', rooms: 'classes', classes: 'classes', teachers: 'classes', students: 'students', parents: 'students' };
const sessions = {};

function ensureDB() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    atomicWrite({
      org: { orgId: 'chuse', orgName: '初色艺术', campusId: 'C01', campusName: '主校区', role: 'admin' },
      dicts: DEFAULT_DICT, ping: 0, points: 10000,
      stats: { inRead: 126, monthRegs: 38, todayAttend: 94, monthTuition: 286400 },
      campuses: [{ id: 1, code: 'C01', name: '主校区', address: '人民路 88 号', status: '启用', orgId: 'chuse' }],
      rooms: [], classes: [], teachers: [], students: [], parents: [],
      enrollments: [], registrations: [], attendances: [], transfers: [], logs: []
    });
  }
}
function readDB() { try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (e) { return {}; } }
function atomicWrite(obj) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}
function sendJSON(res, code, obj) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'
  });
  res.end(JSON.stringify(obj));
}
function nextId(arr) { var mx = 0; arr.forEach(function (x) { var n = parseInt(x.id, 10); if (!isNaN(n) && n > mx) mx = n; }); return mx + 1; }

function getSession(req) {
  const h = req.headers['authorization'] || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  return sessions[m[1]] || null;
}
function checkPerm(req, perm) {
  const s = getSession(req);
  if (!s) return { status: 401, message: '未登录或会话已失效' };
  if (!permissions.can(s.role, perm)) return { status: 403, message: '无权限访问：' + perm };
  return null;
}
function sessionName(req) { const s = getSession(req); return s ? (s.name || 'server') : 'server'; }

/* ---------- 通用集合 CRUD ---------- */
function handleCrud(method, coll, id, query, body, req, res) {
  const err = checkPerm(req, PERM_OF[coll]);
  if (err) return sendJSON(res, err.status, { ok: false, message: err.message });
  const db = readDB();
  const arr = db[coll] || (db[coll] = []);
  const orgId = query.orgId || (getSession(req) || {}).orgId || null;
  const scoped = function (x) { return !orgId || !x.orgId || x.orgId === orgId; };

  if (method === 'GET' && !id) {
    const kw = (query.keyword || '').trim();
    let list = arr.filter(scoped);
    if (kw) list = list.filter(function (x) { return JSON.stringify(x).indexOf(kw) !== -1; });
    return sendJSON(res, 200, { ok: true, data: { list: list, total: list.length } });
  }
  if (method === 'GET' && id) {
    const it = arr.filter(function (x) { return String(x.id) === id; })[0];
    return it ? sendJSON(res, 200, { ok: true, data: it }) : sendJSON(res, 404, { ok: false, message: '记录不存在' });
  }
  if (method === 'POST') {
    const obj = Object.assign({}, body); obj.id = nextId(arr); obj.orgId = orgId || 'chuse';
    arr.unshift(obj); atomicWrite(db); return sendJSON(res, 200, { ok: true, data: obj });
  }
  if (method === 'PUT' && id) {
    for (let i = 0; i < arr.length; i++) {
      if (String(arr[i].id) === id) { Object.assign(arr[i], body); atomicWrite(db); return sendJSON(res, 200, { ok: true, data: arr[i] }); }
    }
    return sendJSON(res, 404, { ok: false, message: '记录不存在' });
  }
  if (method === 'DELETE' && id) {
    for (let j = 0; j < arr.length; j++) {
      if (String(arr[j].id) === id) { const rm = arr.splice(j, 1)[0]; atomicWrite(db); return sendJSON(res, 200, { ok: true, data: rm }); }
    }
    return sendJSON(res, 404, { ok: false, message: '记录不存在' });
  }
  return sendJSON(res, 405, { ok: false, message: '不支持的方法' });
}

/* ---------- 业务端点（复用 business.js 引擎） ---------- */
function runBiz(req, res, perm, db, fn) {
  try { const data = fn(); atomicWrite(db); sendJSON(res, 200, { ok: true, data: data }); }
  catch (err) { sendJSON(res, err.biz ? 200 : 500, { ok: false, message: err.message, code: err.code }); }
}
function handleBiz(method, pathname, query, body, req, res) {
  let m, e, db, kw, list;
  const go = function (perm) { return checkPerm(req, perm); };

  if (pathname === '/api/registrations' && method === 'GET') {
    e = go('registrations'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; }
    db = readDB(); kw = (query.keyword || '').trim();
    list = (db.registrations || []).filter(function (x) { return !kw || JSON.stringify(x).indexOf(kw) !== -1; });
    sendJSON(res, 200, { ok: true, data: { list: list, total: list.length } }); return true;
  }
  if (pathname === '/api/registrations' && method === 'POST') {
    e = go('registrations'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; }
    db = readDB(); runBiz(req, res, 'registrations', db, function () { return business.register(db, Object.assign({ orgId: query.orgId, operator: sessionName(req) }, body)); }); return true;
  }
  m = pathname.match(/^\/api\/registrations\/([^\/]+)\/receipt$/);
  if (m && method === 'POST') { e = go('registrations'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); runBiz(req, res, 'registrations', db, function () { return business.issueReceipt(db, m[1]); }); return true; }
  m = pathname.match(/^\/api\/registrations\/([^\/]+)\/refund-preview$/);
  if (m && method === 'GET') { e = go('registrations'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); try { sendJSON(res, 200, { ok: true, data: business.refundPreview(db, m[1]) }); } catch (err) { sendJSON(res, 200, { ok: false, message: err.message }); } return true; }
  m = pathname.match(/^\/api\/registrations\/([^\/]+)\/refund$/);
  if (m && method === 'POST') { e = go('registrations'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); runBiz(req, res, 'registrations', db, function () { return business.refund(db, Object.assign({ regId: m[1], operator: sessionName(req) }, body)); }); return true; }
  m = pathname.match(/^\/api\/registrations\/([^\/]+)$/);
  if (m && method === 'GET') { e = go('registrations'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); const r = business.findReg(db, m[1]); return r ? (sendJSON(res, 200, { ok: true, data: r }), true) : (sendJSON(res, 404, { ok: false, message: '报名单不存在' }), true); }

  if (pathname === '/api/attendances' && method === 'GET') {
    e = go('attendances'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; }
    db = readDB(); kw = (query.keyword || '').trim();
    list = (db.attendances || []).filter(function (x) { return !kw || JSON.stringify(x).indexOf(kw) !== -1; });
    sendJSON(res, 200, { ok: true, data: { list: list, total: list.length } }); return true;
  }
  if (pathname === '/api/attendances' && method === 'POST') { e = go('attendances'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); runBiz(req, res, 'attendances', db, function () { return business.recordAttendance(db, Object.assign({ orgId: query.orgId, operator: sessionName(req) }, body)); }); return true; }
  if (pathname === '/api/attendances/batch' && method === 'POST') { e = go('attendances'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); runBiz(req, res, 'attendances', db, function () { return business.recordBatch(db, Object.assign({ orgId: query.orgId, operator: sessionName(req) }, body)); }); return true; }
  if (pathname === '/api/attendances/makeup' && method === 'POST') { e = go('attendances'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); runBiz(req, res, 'attendances', db, function () { return business.recordMakeup(db, Object.assign({ orgId: query.orgId, operator: sessionName(req) }, body)); }); return true; }
  m = pathname.match(/^\/api\/attendances\/([^\/]+)\/revoke$/);
  if (m && method === 'POST') { e = go('attendances'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); runBiz(req, res, 'attendances', db, function () { return business.revokeAttendance(db, m[1]); }); return true; }
  if (pathname === '/api/absences' && method === 'GET') { e = go('attendances'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: { list: business.listAbsences(db, query.classCode || '') } }); return true; }
  if (pathname === '/api/attendance-rate' && method === 'GET') { e = go('attendances'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: business.attendanceRate(db, query.classCode || '') }); return true; }

  if (pathname === '/api/transfers' && method === 'GET') { e = go('students'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); list = db.transfers || []; sendJSON(res, 200, { ok: true, data: { list: list, total: list.length } }); return true; }
  if (pathname === '/api/transfers' && method === 'POST') { e = go('students'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); runBiz(req, res, 'students', db, function () { return business.transfer(db, Object.assign({ operator: sessionName(req) }, body)); }); return true; }

  m = pathname.match(/^\/api\/students\/([^\/]+)\/balance$/);
  if (m && method === 'GET') { e = go('students'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: { balance: business.balance(db, m[1]), paid: business.paidLessons(db, m[1]), consumed: business.consumedLessons(db, m[1]) } }); return true; }

  m = pathname.match(/^\/api\/classes\/([^\/]+)\/roster$/);
  if (m && method === 'GET') { e = go('classes'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: { list: business.roster(db, m[1], query.date || business.today()) } }); return true; }

  m = pathname.match(/^\/api\/transfers\/([^\/]+)\/undo$/);
  if (m && method === 'POST') { e = go('students'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); runBiz(req, res, 'students', db, function () { return business.undoTransfer(db, m[1]); }); return true; }
  if (pathname === '/api/tuition-stats' && method === 'GET') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: business.tuitionStats(db, query.classCode || '') }); return true; }
  if (pathname === '/api/blueprint/kpi' && method === 'GET') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: business.blueprintKpi(db) }); return true; }
  if (pathname === '/api/blueprint/aggregate' && method === 'GET') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: business.blueprintAggregate(db) }); return true; }
  if (pathname === '/api/enroll-targets/progress' && method === 'GET') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: { list: business.enrollTargetProgress(db), total: 0 } }); return true; }
  if (pathname === '/api/referral' && method === 'GET') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: business.referralAnalysis(db) }); return true; }
  if (pathname === '/api/finance/overview' && method === 'GET') { e = go('finance'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: business.financeOverview(db, query.period || '') }); return true; }
  if (pathname === '/api/finance/subjects' && method === 'GET') { e = go('finance'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: { list: db.financeSubjects || [], total: (db.financeSubjects || []).length } }); return true; }
  if (pathname === '/api/finance/expenses' && method === 'GET') { e = go('finance'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); var exps = (db.financeExpenses || []).filter(function (x) { return !query.period || x.period === query.period; }); sendJSON(res, 200, { ok: true, data: { list: exps, total: exps.length } }); return true; }
  if (pathname === '/api/finance/expenses' && method === 'POST') { e = go('finance'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); db.financeExpenses = db.financeExpenses || []; var ne = Object.assign({ id: nextId(db.financeExpenses), status: 'pending', orgId: query.orgId, operator: sessionName(req) }, body); db.financeExpenses.unshift(ne); atomicWrite(db); sendJSON(res, 200, { ok: true, data: ne }); return true; }
  if (pathname === '/api/gis' && method === 'GET') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: business.gisDistribution(db) }); return true; }

  /* ===== AI 智慧教学：演示接口（结构对齐前端 ai-api.js；真实算法后续接华为云） ===== */
  if (pathname === '/api/ai/health' && method === 'GET') { sendJSON(res, 200, { status: 'up', module: 'ai', integrated: false }); return true; }
  if (pathname === '/api/ai/actions' && method === 'GET') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: db.aiActions || aiDemo.actions }); return true; }
  if (pathname === '/api/ai/actions' && method === 'POST') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); db.aiActions = db.aiActions || aiDemo.actions.slice(); var na = Object.assign({ id: 'A' + String(Date.now()).slice(-6), usageCount: 0 }, body); db.aiActions.push(na); atomicWrite(db); sendJSON(res, 200, { ok: true, data: na }); return true; }
  m = pathname.match(/^\/api\/ai\/actions\/([^\/]+)$/);
  if (m && method === 'PUT') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); db.aiActions = db.aiActions || aiDemo.actions.slice(); for (var ai_i = 0; ai_i < db.aiActions.length; ai_i++) { if (String(db.aiActions[ai_i].id) === m[1]) { Object.assign(db.aiActions[ai_i], body); atomicWrite(db); sendJSON(res, 200, { ok: true, data: db.aiActions[ai_i] }); return true; } } sendJSON(res, 404, { ok: false, message: '动作不存在' }); return true; }
  if (m && method === 'DELETE') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); db.aiActions = db.aiActions || aiDemo.actions.slice(); for (var ai_j = 0; ai_j < db.aiActions.length; ai_j++) { if (String(db.aiActions[ai_j].id) === m[1]) { db.aiActions.splice(ai_j, 1); atomicWrite(db); sendJSON(res, 200, { ok: true, data: { id: m[1], deleted: true } }); return true; } } sendJSON(res, 404, { ok: false, message: '动作不存在' }); return true; }
  if (pathname === '/api/ai/analysis' && method === 'POST') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } sendJSON(res, 200, { ok: true, data: { taskId: 'T' + String(Date.now()).slice(-6), status: 'queued', progress: 0 } }); return true; }
  m = pathname.match(/^\/api\/ai\/analysis\/([^\/]+)$/);
  if (m && method === 'GET') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } sendJSON(res, 200, { ok: true, data: aiDemo.analysis }); return true; }
  m = pathname.match(/^\/api\/ai\/reports\/([^\/]+)\/publish$/);
  if (m && method === 'POST') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); db.aiReport = Object.assign({}, db.aiReport || aiDemo.report, { id: m[1], status: 'published', reviewed: true }); atomicWrite(db); sendJSON(res, 200, { ok: true, data: { id: m[1], status: 'published' } }); return true; }
  m = pathname.match(/^\/api\/ai\/reports\/([^\/]+)$/);
  if (m && method === 'GET') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: db.aiReport || aiDemo.report }); return true; }
  if (m && method === 'PUT') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); db.aiReport = Object.assign({}, aiDemo.report, body); atomicWrite(db); sendJSON(res, 200, { ok: true, data: db.aiReport }); return true; }
  m = pathname.match(/^\/api\/ai\/growth\/([^\/]+)$/);
  if (m && method === 'GET') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } sendJSON(res, 200, { ok: true, data: aiDemo.growth }); return true; }
  if (pathname === '/api/ai/qa' && method === 'POST') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: aiDemo.answer((body && body.question) || '', db, business) }); return true; }
  if (pathname === '/api/ai/devices' && method === 'GET') { e = go('reports'); if (e) { sendJSON(res, e.status, { ok: false, message: e.message }); return true; } sendJSON(res, 200, { ok: true, data: aiDemo.devices }); return true; }
  if (/^\/api\/ai\//.test(pathname)) { sendJSON(res, 404, { ok: false, message: '未实现的 AI 接口: ' + method + ' ' + pathname }); return true; }

  return false;
}

/* ---------- 汇总路由 ---------- */
function handleApi(method, pathname, query, body, req, res) {
  const db = readDB();

  if (pathname === '/api/health') return sendJSON(res, 200, { ok: true, data: { status: 'up' } });
  if (pathname === '/api/ai/uploads' && method === 'POST') {
    const error = checkPerm(req, 'reports');
    if (error) return sendJSON(res, error.status, { ok: false, message: error.message });
    if (!supportsMediaType(body && body.contentType)) {
      return sendJSON(res, 400, { ok: false, message: '请上传 JPEG、PNG、MP4 或 WebM 文件' });
    }
    try {
      const ticket = createUploadTicket(body.contentType);
      if (ticket) {
        res.setHeader('Cache-Control', 'no-store');
        return sendJSON(res, 200, { ok: true, data: ticket });
      }
    } catch {
      return sendJSON(res, 502, { ok: false, message: 'OBS 上传授权生成失败' });
    }
    return sendJSON(res, 503, { ok: false, message: 'OBS 上传未启用或配置不完整' });
  }
  if (pathname === '/api/dicts') return sendJSON(res, 200, { ok: true, data: db.dicts || DEFAULT_DICT });
  if (pathname === '/api/org/mine') return sendJSON(res, 200, { ok: true, data: db.org });
  if (pathname === '/api/stats/dashboard') return sendJSON(res, 200, { ok: true, data: db.stats });
  if (pathname === '/api/permissions') return sendJSON(res, 200, { ok: true, data: { permissions: permissions.PERMISSIONS, roles: permissions.roles() } });

  if (pathname === '/api/auth/login' && method === 'POST') {
    if (!body.phone || !body.password) return sendJSON(res, 200, { ok: false, message: '请输入手机号和密码' });
    const role = (body.role && permissions.roleDef(body.role)) ? body.role : 'admin';
    const token = 'tok_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    sessions[token] = { role: role, orgId: body.orgId || (db.org && db.org.orgId) || 'chuse', name: body.name || '管理员' };
    return sendJSON(res, 200, { ok: true, data: { token: token, org: db.org, user: { name: body.name || '管理员', phone: body.phone, role: role } } });
  }

  if (pathname === '/api/self-test/ping') {
    if (method === 'POST') { db.ping = (db.ping || 0) + 1; atomicWrite(db); return sendJSON(res, 200, { ok: true, data: { count: db.ping } }); }
    return sendJSON(res, 200, { ok: true, data: { count: db.ping || 0 } });
  }

  if (handleBiz(method, pathname, query, body, req, res)) return;

  const cm = pathname.match(/^\/api\/([a-zA-Z]+)(?:\/([^\/]+))?$/);
  if (cm && PERM_OF[cm[1]] !== undefined) return handleCrud(method, cm[1], cm[2], query, body, req, res);

  return sendJSON(res, 404, { ok: false, message: '未实现: ' + method + ' ' + pathname });
}

/* ---------- 静态资源 ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};
function serveStatic(res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  rel = decodeURIComponent(rel.split('?')[0]);
  const file = path.join(ROOT, rel);
  const relative = path.relative(ROOT, file);
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    res.writeHead(403); return res.end('Forbidden');
  }
  const top = relative.split(path.sep)[0].toLowerCase();
  const fromData = path.relative(DATA_DIR, file);
  const inData = fromData !== '..' && !fromData.startsWith('..' + path.sep) && !path.isAbsolute(fromData);
  if (top === 'server' || top === 'data' || top === 'node_modules' || top.startsWith('.') || inData) {
    res.writeHead(404); return res.end('Not Found');
  }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not Found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname || '/';
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS' });
    return res.end();
  }
  if (pathname.startsWith('/api/')) {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      let body = {};
      try { if (chunks.length) body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { body = {}; }
      handleApi(req.method, pathname, parsed.query, body, req, res);
    });
    return;
  }
  serveStatic(res, pathname);
});

ensureDB();
server.listen(PORT, () => { console.log('[初色智校] 服务已启动: http://localhost:' + PORT + '  (GET /api/health)'); });
