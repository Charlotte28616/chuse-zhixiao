/* 初色智校 · 请求唯一出口（api.js）
   本地（isLocal）走内存 mock 路由（业务端点调用 Business 引擎，含权限 403），绝不 fetch；
   线上 fetch /api/*。企业上下文走 query orgId；线上必须 Authorization: Bearer。 */
(function () {
  var API_PREFIX = '/api';

  var PERM_OF = {
    campuses: 'system', rooms: 'classes', classes: 'classes',
    teachers: 'classes', students: 'students', parents: 'students'
  };

  function qs(params) {
    if (!params) return '';
    var a = [];
    for (var k in params) {
      if (params[k] === undefined || params[k] === null) continue;
      a.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
    }
    return a.length ? ('?' + a.join('&')) : '';
  }
  function nextId(arr) {
    var mx = 0;
    arr.forEach(function (x) { var n = parseInt(x.id, 10); if (!isNaN(n) && n > mx) mx = n; });
    return mx + 1;
  }

  /* ---------- 通用集合 CRUD（本地） ---------- */
  function collRoute(method, path, body, params) {
    var m = path.match(/^\/api\/([a-zA-Z]+)(?:\/([^\/]+))?$/);
    if (!m) return null;
    var coll = m[1], id = m[2];
    if (PERM_OF[coll] === undefined) return null;
    var perm = PERM_OF[coll];
    var db = window.__LOCALDB || (window.__LOCALDB = {});
    if (!window.Auth || !Auth.can(perm)) return { ok: false, status: 403, message: '无权限访问：' + perm };

    var arr = db[coll] || (db[coll] = []);
    if (method === 'GET' && !id) {
      var kw = ((params && params.keyword) || '').trim();
      var list = kw ? arr.filter(function (x) { return JSON.stringify(x).indexOf(kw) !== -1; }) : arr.slice();
      return { ok: true, data: { list: list, total: list.length } };
    }
    if (method === 'GET' && id) {
      var it = arr.filter(function (x) { return String(x.id) === id; })[0];
      return it ? { ok: true, data: it } : { ok: false, status: 404, message: '记录不存在' };
    }
    if (method === 'POST') {
      var obj = {}; for (var k in body) obj[k] = body[k];
      obj.id = nextId(arr);
      obj.orgId = (window.Org ? Org.get().orgId : 'chuse');
      arr.unshift(obj);
      return { ok: true, data: obj };
    }
    if (method === 'PUT' && id) {
      for (var i = 0; i < arr.length; i++) {
        if (String(arr[i].id) === id) { for (var k2 in body) arr[i][k2] = body[k2]; return { ok: true, data: arr[i] }; }
      }
      return { ok: false, status: 404, message: '记录不存在' };
    }
    if (method === 'DELETE' && id) {
      for (var j = 0; j < arr.length; j++) {
        if (String(arr[j].id) === id) { var rm = arr.splice(j, 1)[0]; return { ok: true, data: rm }; }
      }
      return { ok: false, status: 404, message: '记录不存在' };
    }
    return { ok: false, status: 405, message: '不支持的方法' };
  }

  /* ---------- 业务端点（本地，调用 Business 引擎） ---------- */
  function guarded(perm, fn) {
    if (window.Auth && !Auth.can(perm)) return { ok: false, status: 403, message: '无权限访问：' + perm };
    try { return { ok: true, data: fn() }; }
    catch (e) { return { ok: false, message: e.message || '业务处理失败', code: e.code || null }; }
  }
  function bizRoute(method, path, body, params) {
    var B = window.Business; if (!B) return null;
    var db = window.__LOCALDB || (window.__LOCALDB = {});
    var p = path.split('?')[0];
    var kw = ((params && params.keyword) || '').trim();
    var mk = function (extra) { return Object.assign({ orgId: window.Org ? Org.get().orgId : '', operator: window.Auth ? Auth.user().name : '' }, extra); };

    if (p === '/api/registrations' && method === 'GET') {
      return guarded('registrations', function () {
        var list = (db.registrations || []).filter(function (r) { return !kw || JSON.stringify(r).indexOf(kw) !== -1; });
        return { list: list, total: list.length };
      });
    }
    if (p === '/api/registrations' && method === 'POST') return guarded('registrations', function () { return B.register(db, mk(body)); });
    var mReg = p.match(/^\/api\/registrations\/([^\/]+)$/);
    if (mReg && method === 'GET') return guarded('registrations', function () { var r = B.findReg(db, mReg[1]); if (!r) throw new Error('报名单不存在'); return r; });
    var mRc = p.match(/^\/api\/registrations\/([^\/]+)\/receipt$/);
    if (mRc && method === 'POST') return guarded('registrations', function () { return B.issueReceipt(db, mRc[1]); });
    var mRp = p.match(/^\/api\/registrations\/([^\/]+)\/refund-preview$/);
    if (mRp && method === 'GET') return guarded('registrations', function () { return B.refundPreview(db, mRp[1]); });
    var mRf = p.match(/^\/api\/registrations\/([^\/]+)\/refund$/);
    if (mRf && method === 'POST') return guarded('registrations', function () { return B.refund(db, mk(Object.assign({ regId: mRf[1] }, body))); });

    if (p === '/api/attendances' && method === 'GET') {
      return guarded('attendances', function () {
        var list = (db.attendances || []).filter(function (a) { return !kw || JSON.stringify(a).indexOf(kw) !== -1; });
        return { list: list, total: list.length };
      });
    }
    if (p === '/api/attendances' && method === 'POST') return guarded('attendances', function () { return B.recordAttendance(db, mk(body)); });
    if (p === '/api/attendances/batch' && method === 'POST') return guarded('attendances', function () { return B.recordBatch(db, mk(body)); });
    if (p === '/api/attendances/makeup' && method === 'POST') return guarded('attendances', function () { return B.recordMakeup(db, mk(body)); });
    var mRev = p.match(/^\/api\/attendances\/([^\/]+)\/revoke$/);
    if (mRev && method === 'POST') return guarded('attendances', function () { return B.revokeAttendance(db, mRev[1]); });
    if (p === '/api/absences' && method === 'GET') return guarded('attendances', function () { return { list: B.listAbsences(db, (params && params.classCode) || ''), total: 0 }; });
    if (p === '/api/attendance-rate' && method === 'GET') return guarded('attendances', function () { return B.attendanceRate(db, (params && params.classCode) || ''); });

    if (p === '/api/transfers' && method === 'GET') return guarded('students', function () { var list = db.transfers || []; return { list: list, total: list.length }; });
    if (p === '/api/transfers' && method === 'POST') return guarded('students', function () { return B.transfer(db, mk(body)); });

    var mBal = p.match(/^\/api\/students\/([^\/]+)\/balance$/);
    if (mBal && method === 'GET') return guarded('students', function () { return { balance: B.balance(db, mBal[1]), paid: B.paidLessons(db, mBal[1]), consumed: B.consumedLessons(db, mBal[1]) }; });

    var mRos = p.match(/^\/api\/classes\/([^\/]+)\/roster$/);
    if (mRos && method === 'GET') return guarded('classes', function () { return { list: B.roster(db, mRos[1], (params && params.date) || B.today()) }; });

    var mUndo = p.match(/^\/api\/transfers\/([^\/]+)\/undo$/);
    if (mUndo && method === 'POST') return guarded('students', function () { return B.undoTransfer(db, mUndo[1]); });
    if (p === '/api/tuition-stats' && method === 'GET') return guarded('reports', function () { return B.tuitionStats(db, (params && params.classCode) || ''); });
    if (p === '/api/blueprint/kpi' && method === 'GET') return guarded('reports', function () { return B.blueprintKpi(db); });
    if (p === '/api/blueprint/aggregate' && method === 'GET') return guarded('reports', function () { return B.blueprintAggregate(db); });
    if (p === '/api/enroll-targets/progress' && method === 'GET') return guarded('reports', function () { return { list: B.enrollTargetProgress(db), total: 0 }; });
    if (p === '/api/referral' && method === 'GET') return guarded('reports', function () { return B.referralAnalysis(db); });
    if (p === '/api/finance/overview' && method === 'GET') return guarded('finance', function () { return B.financeOverview(db, (params && params.period) || ''); });
    if (p === '/api/finance/subjects' && method === 'GET') return guarded('finance', function () { return { list: db.financeSubjects || [], total: (db.financeSubjects || []).length }; });
    if (p === '/api/finance/expenses' && method === 'GET') { return guarded('finance', function () { var list = (db.financeExpenses || []).filter(function (e) { return !params.period || e.period === params.period; }); return { list: list, total: list.length }; }); }
    if (p === '/api/finance/expenses' && method === 'POST') return guarded('finance', function () { db.financeExpenses = db.financeExpenses || []; var o = Object.assign({ id: nextId(db.financeExpenses), status: 'pending' }, body, mk({})); db.financeExpenses.unshift(o); return o; });
    if (p === '/api/gis' && method === 'GET') return guarded('reports', function () { return B.gisDistribution(db); });

    return null;
  }

  /* ---------- 本地路由总表 ---------- */
  function localRoute(method, path, body, params) {
    var db = window.__LOCALDB || (window.__LOCALDB = {});
    var p = path.split('?')[0];

    if (p === '/api/health') return { ok: true, data: { status: 'up', mode: 'mock' } };
    if (p === '/api/org/mine') return { ok: true, data: window.Org.get() };
    if (p === '/api/dicts') return { ok: true, data: window.Dict.data };
    if (p === '/api/permissions') return { ok: true, data: { permissions: window.Permissions.PERMISSIONS, roles: window.Permissions.roles() } };
    if (p === '/api/stats/dashboard') return { ok: true, data: db.stats };
    if (p === '/api/self-test/ping') {
      if (method === 'POST') { db.ping = (db.ping || 0) + 1; return { ok: true, data: { count: db.ping } }; }
      return { ok: true, data: { count: db.ping || 0 } };
    }

    var br = bizRoute(method, p, body, params);
    if (br) return br;

    var cr = collRoute(method, p, body, params);
    if (cr) return cr;

    return { ok: false, message: 'mock 未实现接口: ' + method + ' ' + p };
  }

  /* ---------- 统一请求 ---------- */
  /* 演示自动登录：线上（非本地）且无 token 时，自动 POST /api/auth/login 换 token 并落盘。
     仅用于演示/联调（后端登录为演示实现，不校验密码）；生产环境请改为正式登录页。 */
  var _loginP = null;
  function ensureLogin() {
    if (window.isLocal && window.isLocal()) return Promise.resolve();
    var has = false; try { has = !!localStorage.getItem('chuse.token'); } catch (e) {}
    if (has) return Promise.resolve();
    if (_loginP) return _loginP;
    var side = (document.body && document.body.getAttribute('data-side')) || '';
    var role = side === 'teacher' ? 'teacher' : (side === 'parent' ? 'parent' : 'admin');
    var uname = side === 'teacher' ? '教师' : (side === 'parent' ? '家长' : '演示管理员');
    _loginP = fetch(API_PREFIX + '/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'demo', name: uname, role: role })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.ok && j.data && j.data.token) { try { localStorage.setItem('chuse.token', j.data.token); } catch (e) {} }
      return j;
    }).catch(function () { return { ok: false }; });
    return _loginP;
  }
  function request(method, path, body, params) {
    params = params || {};
    if (params.orgId === undefined) { try { params.orgId = window.Org.get().orgId; } catch (e) {} }
    var full = path + qs(params);

    if (window.isLocal && window.isLocal()) {
      return new Promise(function (resolve) {
        setTimeout(function () { resolve(localRoute(method, path, body, params)); }, 20);
      });
    }

    function doFetch() {
      var headers = { 'Content-Type': 'application/json' };
      var token = null;
      try { token = localStorage.getItem('chuse.token'); } catch (e) {}
      if (token) headers['Authorization'] = 'Bearer ' + token;
      return fetch(full, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined })
        .then(function (r) {
          return r.json().catch(function () { return { ok: false, status: r.status, message: '响应解析失败（状态 ' + r.status + '）' }; })
            .then(function (j) { if (r.status === 403) { j.status = 403; j.ok = false; } if (r.status === 401) { j.status = 401; j.ok = false; } return j; });
        });
    }

    return ensureLogin().then(doFetch).then(function (j) {
      /* token 失效（如服务重启换会话）→ 清旧 token 自动重登一次再重试 */
      if (j && j.ok === false && j.status === 401) {
        try { localStorage.removeItem('chuse.token'); } catch (e) {}
        _loginP = null;
        return ensureLogin().then(doFetch);
      }
      return j;
    }).catch(function (e) { return { ok: false, message: '网络异常: ' + e.message }; });
  }

  window.Api = {
    get: function (path, params) { return request('GET', path, null, params); },
    post: function (path, body, params) { return request('POST', path, body, params); },
    put: function (path, body, params) { return request('PUT', path, body, params); },
    del: function (path, params) { return request('DELETE', path, null, params); }
  };
})();