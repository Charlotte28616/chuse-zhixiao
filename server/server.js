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

  /* ===== AI 智慧教学：演示接口（登录即可；家长的报告/成长档案按归属 + 已发布过滤） ===== */
  if (pathname === '/api/ai/health' && method === 'GET') { sendJSON(res, 200, { status: 'up', module: 'ai', integrated: false }); return true; }
  if (pathname === '/api/ai/actions' && method === 'GET') { if (!getSession(req)) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: db.aiActions || aiDemo.actions }); return true; }
  if (pathname === '/api/ai/actions' && method === 'POST') { if (!getSession(req)) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } db = readDB(); db.aiActions = db.aiActions || aiDemo.actions.slice(); var na = Object.assign({ id: 'A' + String(Date.now()).slice(-6), usageCount: 0 }, body); db.aiActions.push(na); atomicWrite(db); sendJSON(res, 200, { ok: true, data: na }); return true; }
  m = pathname.match(/^\/api\/ai\/actions\/([^\/]+)$/);
  if (m && method === 'PUT') { if (!getSession(req)) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } db = readDB(); db.aiActions = db.aiActions || aiDemo.actions.slice(); for (var ai_i = 0; ai_i < db.aiActions.length; ai_i++) { if (String(db.aiActions[ai_i].id) === m[1]) { Object.assign(db.aiActions[ai_i], body); atomicWrite(db); sendJSON(res, 200, { ok: true, data: db.aiActions[ai_i] }); return true; } } sendJSON(res, 404, { ok: false, message: '动作不存在' }); return true; }
  if (m && method === 'DELETE') { if (!getSession(req)) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } db = readDB(); db.aiActions = db.aiActions || aiDemo.actions.slice(); for (var ai_j = 0; ai_j < db.aiActions.length; ai_j++) { if (String(db.aiActions[ai_j].id) === m[1]) { db.aiActions.splice(ai_j, 1); atomicWrite(db); sendJSON(res, 200, { ok: true, data: { id: m[1], deleted: true } }); return true; } } sendJSON(res, 404, { ok: false, message: '动作不存在' }); return true; }
  if (pathname === '/api/ai/analysis' && method === 'POST') { if (!getSession(req)) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } sendJSON(res, 200, { ok: true, data: { taskId: 'T' + String(Date.now()).slice(-6), status: 'queued', progress: 0 } }); return true; }
  m = pathname.match(/^\/api\/ai\/analysis\/([^\/]+)$/);
  if (m && method === 'GET') { if (!getSession(req)) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } sendJSON(res, 200, { ok: true, data: aiDemo.analysis }); return true; }
  m = pathname.match(/^\/api\/ai\/reports\/([^\/]+)\/publish$/);
  if (m && method === 'POST') { var ps = getSession(req); if (!ps) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } if (ps.role === 'parent') { sendJSON(res, 403, { ok: false, message: '家长无权发布报告' }); return true; } db = readDB(); db.aiReport = Object.assign({}, db.aiReport || aiDemo.report, { id: m[1], status: 'published', reviewed: true }); atomicWrite(db); sendJSON(res, 200, { ok: true, data: { id: m[1], status: 'published' } }); return true; }
  m = pathname.match(/^\/api\/ai\/reports\/([^\/]+)$/);
  if (m && method === 'GET') { var gs = getSession(req); if (!gs) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } db = readDB(); var rpt = db.aiReport || aiDemo.report; if (gs.role === 'parent' && rpt.status !== 'published') { sendJSON(res, 404, { ok: false, message: '报告不存在或未发布' }); return true; } sendJSON(res, 200, { ok: true, data: rpt }); return true; }
  if (m && method === 'PUT') { var us = getSession(req); if (!us) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } if (us.role === 'parent') { sendJSON(res, 403, { ok: false, message: '家长无权编辑报告' }); return true; } db = readDB(); db.aiReport = Object.assign({}, aiDemo.report, body); atomicWrite(db); sendJSON(res, 200, { ok: true, data: db.aiReport }); return true; }
  m = pathname.match(/^\/api\/ai\/growth\/([^\/]+)$/);
  if (m && method === 'GET') { var xs = getSession(req); if (!xs) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } if (xs.role === 'parent' && (xs.childIds || []).map(String).indexOf(String(m[1])) === -1) { sendJSON(res, 404, { ok: false, message: '该学生不存在' }); return true; } var gr = JSON.parse(JSON.stringify(aiDemo.growth)); if (xs.role === 'parent') { gr.lessons = (gr.lessons || []).filter(function (l) { return l.published; }); } sendJSON(res, 200, { ok: true, data: gr }); return true; }
  if (pathname === '/api/ai/qa' && method === 'POST') { if (!getSession(req)) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } db = readDB(); sendJSON(res, 200, { ok: true, data: aiDemo.answer((body && body.question) || '', db, business) }); return true; }
  if (pathname === '/api/ai/devices' && method === 'GET') { if (!getSession(req)) { sendJSON(res, 401, { ok: false, message: '未登录' }); return true; } sendJSON(res, 200, { ok: true, data: aiDemo.devices }); return true; }
  if (/^\/api\/ai\//.test(pathname)) { sendJSON(res, 404, { ok: false, message: '未实现的 AI 接口: ' + method + ' ' + pathname }); return true; }

  return false;
}

/* ---------- 小程序端 /api/mp/*：按登录身份过滤（家长只看自己孩子 / 教师只看自己班） ---------- */
function handleMp(method, pathname, query, body, req, res) {
  if (!/^\/api\/mp\//.test(pathname)) return false;
  let m;
  const s = getSession(req);
  if (!s) { sendJSON(res, 401, { ok: false, message: '未登录或会话已失效' }); return true; }
  const db = readDB();
  const classes = db.classes || [];
  const students = db.students || [];
  const attendances = db.attendances || [];
  const enrollments = db.enrollments || [];
  const isTeacher = s.role === 'teacher';
  const isParent = s.role === 'parent';
  const childIds = function () { return (s.childIds || []).map(String); };
  const myClassCodes = function () {
    if (isTeacher) return classes.filter(function (c) { return c.teacher === s.teacherName; }).map(function (c) { return c.code; });
    if (isParent) { const ids = childIds(); return enrollments.filter(function (e) { return ids.indexOf(String(e.studentId)) !== -1 && !e.leaveDate; }).map(function (e) { return e.classCode; }); }
    return classes.map(function (c) { return c.code; });
  };

  if (pathname === '/api/mp/me' && method === 'GET') { sendJSON(res, 200, { ok: true, data: { role: s.role, name: s.name, teacherName: s.teacherName || '', parentName: s.parentName || '', childIds: s.childIds || [] } }); return true; }

  if (pathname === '/api/mp/classes' && method === 'GET') {
    let list = classes;
    if (isTeacher) list = list.filter(function (c) { return c.teacher === s.teacherName; });
    else if (isParent) { const cc = myClassCodes(); list = list.filter(function (c) { return cc.indexOf(c.code) !== -1; }); }
    sendJSON(res, 200, { ok: true, data: { list: list, total: list.length } }); return true;
  }
  m = pathname.match(/^\/api\/mp\/classes\/([^\/]+)\/roster$/);
  if (m && method === 'GET') {
    const cc = m[1];
    if (isTeacher) { const c = classes.filter(function (x) { return x.code === cc; })[0]; if (!c || c.teacher !== s.teacherName) { sendJSON(res, 403, { ok: false, message: '无权查看该班级' }); return true; } }
    let list = business.roster(db, cc, query.date || business.today());
    if (isParent) { const ids = childIds(); list = list.filter(function (x) { return ids.indexOf(String(x.id)) !== -1; }); }
    sendJSON(res, 200, { ok: true, data: { list: list } }); return true;
  }
  if (pathname === '/api/mp/attendances' && method === 'GET') {
    let list = attendances;
    if (isTeacher) { const cc = myClassCodes(); list = list.filter(function (a) { return cc.indexOf(a.classCode) !== -1; }); }
    else if (isParent) { const ids = childIds(); list = list.filter(function (a) { return ids.indexOf(String(a.studentId)) !== -1; }); }
    sendJSON(res, 200, { ok: true, data: { list: list, total: list.length } }); return true;
  }
  if (pathname === '/api/mp/attendances' && method === 'POST') {
    if (isParent) { sendJSON(res, 403, { ok: false, message: '家长无权登记考勤' }); return true; }
    if (isTeacher) { const c = classes.filter(function (x) { return x.code === body.classCode; })[0]; if (!c || c.teacher !== s.teacherName) { sendJSON(res, 403, { ok: false, message: '只能登记自己班级的考勤' }); return true; } }
    try { const r = business.recordAttendance(db, Object.assign({ orgId: s.orgId, operator: s.name }, body)); atomicWrite(db); sendJSON(res, 200, { ok: true, data: r }); }
    catch (e2) { sendJSON(res, 200, { ok: false, message: e2.message, code: e2.code }); }
    return true;
  }
  if (pathname === '/api/mp/attendance-rate' && method === 'GET') {
    let list = attendances;
    if (isTeacher) { const cc = myClassCodes(); list = list.filter(function (a) { return cc.indexOf(a.classCode) !== -1; }); }
    else if (isParent) { const ids = childIds(); list = list.filter(function (a) { return ids.indexOf(String(a.studentId)) !== -1; }); }
    const should = list.length; const actual = list.filter(function (a) { return a.status === 'present' || a.status === 'makeup'; }).length;
    sendJSON(res, 200, { ok: true, data: { should: should, actual: actual, rate: should ? Math.round(actual / should * 1000) / 10 : 0 } }); return true;
  }
  if (pathname === '/api/mp/children' && method === 'GET') {
    let list = isParent ? students.filter(function (x) { return childIds().indexOf(String(x.id)) !== -1; }) : students;
    list = list.map(function (x) { return { id: x.id, name: x.name, code: x.code, status: x.status }; });
    sendJSON(res, 200, { ok: true, data: { list: list, total: list.length } }); return true;
  }
  sendJSON(res, 404, { ok: false, message: '未实现的 mp 接口: ' + method + ' ' + pathname }); return true;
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
    if (!body.password) return sendJSON(res, 200, { ok: false, message: '请输入密码' });
    const allowRoles = ['admin', 'teacher', 'parent'];
    const role = allowRoles.indexOf(body.role) >= 0 ? body.role : (permissions.roleDef(body.role) ? body.role : 'admin');
    const token = 'tok_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const sess = { role: role, orgId: body.orgId || (db.org && db.org.orgId) || 'chuse', name: body.name || '管理员' };
    if (role === 'teacher') {
      const tl = db.teachers || [];
      const t = tl.filter(function (x) { return body.phone && x.phone === body.phone; })[0] || tl[0];
      if (t) { sess.teacherId = t.id; sess.teacherName = t.name; sess.name = t.name; }
    } else if (role === 'parent') {
      const pl = db.parents || [];
      const p = pl.filter(function (x) { return body.phone && x.phone === body.phone; })[0] || pl[0];
      if (p) {
        sess.parentId = p.id; sess.parentName = p.name; sess.name = p.name;
        sess.childIds = (db.students || []).filter(function (st) { return st.parentName === p.name || st.phone === p.phone; }).map(function (st) { return st.id; });
      } else { sess.childIds = []; }
    }
    sessions[token] = sess;
    return sendJSON(res, 200, { ok: true, data: { token: token, org: db.org, user: { name: sess.name, phone: body.phone, role: role } } });
  }

  if (pathname === '/api/self-test/ping') {
    if (method === 'POST') { db.ping = (db.ping || 0) + 1; atomicWrite(db); return sendJSON(res, 200, { ok: true, data: { count: db.ping } }); }
    return sendJSON(res, 200, { ok: true, data: { count: db.ping || 0 } });
  }

  if (handleMp(method, pathname, query, body, req, res)) return;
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
