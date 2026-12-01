/* 初色智校 · 公共层（企业上下文 Org / 当前用户 Auth / 权限菜单 / UI 组件 / 通用 CRUD）
   依赖：permissions.js（须在本文件之前加载）。本地（isLocal）同步注入 mock.js。 */
(function () {
  /* ---------- 环境判定（唯一出口） ---------- */
  function isLocal() {
    var h = (location.hostname || '').toLowerCase();
    return location.protocol === 'file:' || h === '' || h === 'localhost' || h === '127.0.0.1' || h === '::1';
  }
  window.isLocal = isLocal;

  if (isLocal() && !window.__MOCK_LOADED__) {
    document.write('<script src="mock.js"><\/script>');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  window.esc = esc;

  /* ---------- 企业上下文 Org ---------- */
  var ORG_KEY = 'chuse.org';
  var DEFAULT_ORG = { orgId: 'chuse', orgName: '初色艺术', campusId: 'C01', campusName: '主校区', role: 'admin' };
  var _org = null;
  function loadOrg() {
    if (_org) return _org;
    var d = {}, k;
    for (k in DEFAULT_ORG) d[k] = DEFAULT_ORG[k];
    try { var s = localStorage.getItem(ORG_KEY); if (s) { var o = JSON.parse(s); for (k in o) d[k] = o[k]; } } catch (e) {}
    _org = d; return _org;
  }
  window.Org = {
    get: function () { var s = loadOrg(), o = {}, k; for (k in s) o[k] = s[k]; return o; },
    set: function (patch) {
      var s = loadOrg(); patch = patch || {};
      for (var k in patch) s[k] = patch[k];
      _org = s;
      try { localStorage.setItem(ORG_KEY, JSON.stringify(s)); } catch (e) {}
      document.dispatchEvent(new CustomEvent('org:change', { detail: this.get() }));
      return this.get();
    },
    reset: function () { _org = null; try { localStorage.removeItem(ORG_KEY); } catch (e) {} return loadOrg(); }
  };

  /* ---------- 当前用户 Auth ---------- */
  var USER_KEY = 'chuse.user';
  var DEFAULT_USER = { name: '管理员', role: 'admin' };
  var _user = null;
  function loadUser() {
    if (_user) return _user;
    var d = {}, k;
    for (k in DEFAULT_USER) d[k] = DEFAULT_USER[k];
    try { var s = localStorage.getItem(USER_KEY); if (s) { var o = JSON.parse(s); for (k in o) d[k] = o[k]; } } catch (e) {}
    _user = d; return _user;
  }
  window.Auth = {
    user: function () { var s = loadUser(), o = {}, k; for (k in s) o[k] = s[k]; return o; },
    role: function () { return loadUser().role; },
    can: function (perm) {
      if (!perm) return true;
      if (!window.Permissions) return true;
      return window.Permissions.can(this.role(), perm);
    },
    perms: function () { return window.Permissions ? window.Permissions.rolePerms(this.role()) : []; },
    switchRole: function (role) {
      var s = loadUser(); s.role = role; _user = s;
      try { localStorage.setItem(USER_KEY, JSON.stringify(s)); } catch (e) {}
      document.dispatchEvent(new CustomEvent('auth:change', { detail: this.user() }));
      return this.user();
    }
  };

  /* ---------- 导航 ---------- */
  var NAV = [
    { group: '概览', items: [
      { page: 'index', label: '工作台', href: 'index.html', ic: '◈', perm: null },
      { page: 'blueprint', label: '校长蓝图', href: 'blueprint.html', ic: '📊', perm: 'reports' }
    ]},
    { group: '家庭管理', items: [
      { page: 'students', label: '学员档案', href: 'students.html', ic: '👤', perm: 'students' },
      { page: 'parents', label: '家长管理', href: 'parents.html', ic: '👪', perm: 'students' }
    ]},
    { group: '校区教学', items: [
      { page: 'campus', label: '校区管理', href: 'campus.html', ic: '🏫', perm: 'system' },
      { page: 'rooms', label: '教室管理', href: 'rooms.html', ic: '🚪', perm: 'classes' },
      { page: 'classes', label: '班级管理', href: 'classes.html', ic: '📚', perm: 'classes' },
      { page: 'teachers', label: '教师管理', href: 'teachers.html', ic: '🧑‍🏫', perm: 'classes' },
      { page: 'schedule', label: '课表排课', href: 'schedule.html', ic: '🗓', perm: 'classes' }
    ]},
    { group: '日常运营', items: [
      { page: 'registration', label: '报名收费', href: 'registration.html', ic: '🧾', perm: 'registrations' },
      { page: 'transfers', label: '转班管理', href: 'transfers.html', ic: '🔀', perm: 'students' },
      { page: 'attendances', label: '考勤课消', href: 'attendances.html', ic: '✓', perm: 'attendances' },
      { page: 'attendance-new', label: '登记考勤', href: 'attendance-new.html', ic: '✎', perm: 'attendances' },
      { page: 'makeup', label: '缺课补课', href: 'makeup.html', ic: '↺', perm: 'attendances' },
      { page: 'attendance-rate', label: '出勤率', href: 'attendance-rate.html', ic: '📈', perm: 'attendances' }
    ]},
    { group: '报表财务', items: [
      { page: 'tuition-stats', label: '课消统计', href: 'tuition-stats.html', ic: '💹', perm: 'reports' },
      { page: 'enroll-targets', label: '招生指标', href: 'enroll-targets.html', ic: '🎯', perm: 'reports' },
      { page: 'referral-analysis', label: '老带新', href: 'referral-analysis.html', ic: '🤝', perm: 'reports' },
      { page: 'gis-analysis', label: 'GIS 分布', href: 'gis-analysis.html', ic: '🗺', perm: 'reports' },
      { page: 'finance', label: '财务报销', href: 'finance.html', ic: '💰', perm: 'finance' }
    ]},
    { group: 'AI 智慧教学', items: [
      { page: 'ai-classroom', label: 'AI 智慧课堂', href: 'ai-classroom.html', perm: 'reports' },
      { page: 'ai-action-library', label: '标准动作库', href: 'ai-action-library.html', perm: 'reports' },
      { page: 'ai-analysis', label: '动作对比分析', href: 'ai-analysis.html', perm: 'reports' },
      { page: 'ai-report', label: 'AI 学习报告', href: 'ai-report.html', perm: 'reports' },
      { page: 'ai-assistant', label: 'AI 智能助手', href: 'ai-assistant.html', perm: 'reports' },
      { page: 'ai-devices', label: '设备管理', href: 'ai-devices.html', perm: 'system' }
    ]},
    { group: '系统', items: [
      { page: 'system', label: '账号与权限', href: 'system.html', ic: '🔐', perm: 'users.manage' },
      { page: 'self-test', label: '系统自检', href: 'self-test.html', ic: '🩺', perm: null }
    ]}
  ];

  function currentPage() { return document.body ? (document.body.getAttribute('data-page') || '') : ''; }

  function renderNav() {
    var nav = document.getElementById('app-nav');
    if (!nav) return;
    var org = Org.get();
    var cp = currentPage();
    var html = '';
    html += '<div class="brand"><div class="brand-mark">初</div><div>' +
              '<div class="brand-name">初色智校</div>' +
              '<div class="brand-sub">' + esc(org.orgName) + ' · ' + esc(org.campusName) + ' · ' + esc(Dict.label('role', org.role)) + '</div>' +
            '</div></div>';
    /* 一级：大模块；点开显示该模块下的二级小项（手风琴，默认展开当前页所在模块） */
    var groups = [];
    for (var i = 0; i < NAV.length; i++) {
      var g = NAV[i];
      var items = g.items.filter(function (it) {
        return !it.perm || !window.Auth || Auth.can(it.perm);
      });
      if (items.length) groups.push({ name: g.group, items: items });
    }
    var activeIdx = 0;
    for (var k = 0; k < groups.length; k++) {
      if (groups[k].items.some(function (it) { return it.page === cp; })) { activeIdx = k; break; }
    }
    for (var gi = 0; gi < groups.length; gi++) {
      var grp = groups[gi];
      var open = gi === activeIdx ? ' open' : '';
      html += '<div class="nav-group' + open + '">' +
                '<div class="nav-group-head"><span>' + esc(grp.name) + '</span><span class="chev">▾</span></div>' +
                '<div class="nav-group-body">';
      for (var j = 0; j < grp.items.length; j++) {
        var it = grp.items[j];
        var active = it.page === cp ? ' active' : '';
        html += '<a class="nav-item' + active + '" href="' + it.href + '" data-page="' + it.page + '"><span>' + esc(it.label) + '</span></a>';
      }
      html += '</div></div>';
    }
    /* 角色切换（演示权限：菜单可见 + 接口 403 双校验） */
    if (window.Permissions && window.Auth) {
      var roles = Permissions.roles();
      var opts = roles.map(function (r) {
        return '<option value="' + r.code + '"' + (r.code === Auth.role() ? ' selected' : '') + '>' + esc(r.name) + '</option>';
      }).join('');
      html += '<div class="nav-foot">初色智校 · M1<br>当前角色：<br>' +
              '<select id="roleSwitch" class="select" style="height:30px;margin-top:4px">' + opts + '</select></div>';
    } else {
      html += '<div class="nav-foot">初色智校 · M1</div>';
    }
    nav.innerHTML = html;
    var heads = nav.querySelectorAll('.nav-group-head');
    for (var h = 0; h < heads.length; h++) {
      heads[h].addEventListener('click', function () {
        var grp = this.parentNode;
        var isOpen = grp.classList.contains('open');
        var all = nav.querySelectorAll('.nav-group');
        for (var a = 0; a < all.length; a++) all[a].classList.remove('open');
        if (!isOpen) grp.classList.add('open');
      });
    }
    var sel = nav.querySelector('#roleSwitch');
    if (sel) sel.addEventListener('change', function () { Auth.switchRole(this.value); location.reload(); });
  }

  /* ---------- UI 组件 ---------- */
  function toastHost() {
    var host = document.querySelector('.toast-host');
    if (!host) { host = document.createElement('div'); host.className = 'toast-host'; document.body.appendChild(host); }
    return host;
  }
  var UI = {
    toast: function (msg, type) {
      var host = toastHost();
      var el = document.createElement('div');
      el.className = 'toast' + (type ? ' ' + type : '');
      el.textContent = msg;
      host.appendChild(el);
      while (host.children.length > 3) host.removeChild(host.firstChild);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2000);
    },
    confirm: function (msg, onOk) { if (window.confirm(msg)) { if (typeof onOk === 'function') onOk(); } },
    drawer: function (opts) {
      opts = opts || {};
      var mask = document.createElement('div'); mask.className = 'drawer-mask';
      var panel = document.createElement('div'); panel.className = 'drawer';
      panel.innerHTML =
        '<div class="drawer-head"><span>' + esc(opts.title || '') + '</span><button class="drawer-x" aria-label="关闭">×</button></div>' +
        '<div class="drawer-body">' + (opts.bodyHTML || '') + '</div>' +
        '<div class="drawer-foot"><button class="btn" data-act="cancel">取消</button>' +
        '<button class="btn btn-primary" data-act="ok">' + esc(opts.okText || '保存') + '</button></div>';
      document.body.appendChild(mask); document.body.appendChild(panel);
      function close() { if (mask.parentNode) mask.parentNode.removeChild(mask); if (panel.parentNode) panel.parentNode.removeChild(panel); }
      mask.addEventListener('click', close);
      panel.querySelector('.drawer-x').addEventListener('click', close);
      panel.querySelector('[data-act=cancel]').addEventListener('click', close);
      panel.querySelector('[data-act=ok]').addEventListener('click', function () { if (opts.onOk) opts.onOk(close, panel); });
      if (opts.onMount) opts.onMount(panel);
      return { close: close, panel: panel };
    }
  };
  window.UI = UI;

  /* ---------- 通用 CRUD 页面引擎 ---------- */
  UI.crud = function (cfg) {
    var host = document.getElementById(cfg.mount || 'crud-main');
    if (!host) return;
    var idKey = cfg.idKey || 'id';

    if (window.Auth && !Auth.can(cfg.perm)) {
      host.innerHTML = '<div class="card"><div class="empty">无权限访问：' + esc(cfg.title || '') +
        '（当前角色：' + esc(window.Dict ? Dict.label('role', Auth.role()) : Auth.role()) + '）</div></div>';
      return;
    }

    host.innerHTML =
      '<div class="crud-bar">' +
        '<input class="input crud-search" placeholder="输入关键字搜索">' +
        '<button class="btn" data-act="search">查询</button>' +
        '<span style="flex:1"></span>' +
        '<button class="btn btn-primary" data-act="new">+ ' + esc(cfg.newLabel || '新建') + '</button>' +
      '</div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr>' +
        cfg.columns.map(function (c) { return '<th' + (c.align === 'right' ? ' class="num"' : '') + '>' + esc(c.label) + '</th>'; }).join('') +
        '<th style="width:120px">操作</th></tr></thead>' +
        '<tbody id="crud-body"><tr><td colspan="' + (cfg.columns.length + 1) + '" class="empty">加载中…</td></tr></tbody></table></div>';

    var searchInput = host.querySelector('.crud-search');
    var tbody = host.querySelector('#crud-body');
    var lastList = [];

    function fieldHTML(f, val) {
      var id = 'f_' + f.key;
      var label = '<div class="field"><label>' + esc(f.label) + (f.required ? ' <span class="req">*</span>' : '') + '</label>';
      var input;
      if (f.type === 'select') {
        var opts = f.options || (f.dict ? Dict.options(f.dict) : []);
        input = '<select class="select" id="' + id + '">' + opts.map(function (o) {
          return '<option value="' + esc(o.value) + '"' + (String(o.value) === String(val) ? ' selected' : '') + '>' + esc(o.label) + '</option>';
        }).join('') + '</select>';
      } else if (f.type === 'number') {
        input = '<input class="input" id="' + id + '" type="number" value="' + (val == null ? '' : esc(val)) + '">';
      } else {
        input = '<input class="input" id="' + id + '" value="' + (val == null ? '' : esc(val)) + '">';
      }
      return label + input + '</div>';
    }
    function cellHTML(c, row) {
      var v = row[c.key];
      if (c.type && c.type.indexOf('dict:') === 0) return esc(Dict.label(c.type.slice(5), v));
      if (c.type === 'money') return '¥' + Number(v || 0).toLocaleString('zh-CN');
      if (c.type === 'tag') return '<span class="tag tag-info">' + esc(v == null || v === '' ? '—' : v) + '</span>';
      return esc(v == null || v === '' ? '—' : v);
    }
    function render(list) {
      lastList = list || [];
      if (!lastList.length) { tbody.innerHTML = '<tr><td colspan="' + (cfg.columns.length + 1) + '" class="empty">暂无数据</td></tr>'; return; }
      tbody.innerHTML = lastList.map(function (row) {
        var tds = cfg.columns.map(function (c) { return '<td' + (c.align === 'right' ? ' class="num"' : '') + '>' + cellHTML(c, row) + '</td>'; }).join('');
        return '<tr data-id="' + esc(row[idKey]) + '">' + tds +
          '<td><button class="btn btn-sm" data-act="edit">编辑</button> ' +
          '<button class="btn btn-sm btn-danger" data-act="del">删除</button></td></tr>';
      }).join('');
    }
    function load() {
      tbody.innerHTML = '<tr><td colspan="' + (cfg.columns.length + 1) + '" class="empty">加载中…</td></tr>';
      Api.get(cfg.endpoint, { keyword: searchInput.value || '' }).then(function (r) {
        if (r && r.ok) { render(r.data.list); }
        else {
          var m = (r && r.message) || '加载失败';
          tbody.innerHTML = '<tr><td colspan="' + (cfg.columns.length + 1) + '" class="empty">' + esc(m) + '</td></tr>';
          if (r && (r.status === 403 || r.message)) UI.toast(m, 'danger');
        }
      });
    }
    function openForm(row) {
      var bodyHTML = '<div class="form-2col">' + cfg.fields.map(function (f) { return fieldHTML(f, row ? row[f.key] : undefined); }).join('') + '</div>';
      UI.drawer({
        title: (row ? '编辑' : '新建') + ' · ' + (cfg.title || ''),
        bodyHTML: bodyHTML,
        onOk: function (close, panel) {
          var data = {};
          cfg.fields.forEach(function (f) {
            var el = panel.querySelector('#f_' + f.key);
            var v = el ? el.value : '';
            if (f.type === 'number') v = (v === '' ? '' : Number(v));
            data[f.key] = v;
          });
          for (var i = 0; i < cfg.fields.length; i++) {
            var f = cfg.fields[i];
            if (f.required && (data[f.key] === '' || data[f.key] == null)) { UI.toast('请填写：' + f.label, 'warning'); return; }
          }
          var req = row ? Api.put(cfg.endpoint + '/' + row[idKey], data) : Api.post(cfg.endpoint, data);
          req.then(function (r) {
            if (r && r.ok) { close(); UI.toast('已保存', 'success'); load(); }
            else UI.toast((r && r.message) || '保存失败', 'danger');
          });
        }
      });
    }

    host.addEventListener('click', function (e) {
      var t = e.target; var act = t.getAttribute('data-act'); if (!act) return;
      if (act === 'search') { load(); return; }
      if (act === 'new') { openForm(null); return; }
      var tr = t.closest('tr'); var id = tr ? tr.getAttribute('data-id') : null;
      if (act === 'edit') {
        var row = lastList.filter(function (x) { return String(x[idKey]) === id; })[0];
        openForm(row || {});
      } else if (act === 'del') {
        UI.confirm('确认删除该记录？删除后不可恢复。', function () {
          Api.del(cfg.endpoint + '/' + id).then(function (r) {
            if (r && r.ok) { UI.toast('已删除', 'success'); load(); }
            else UI.toast((r && r.message) || '删除失败', 'danger');
          });
        });
      }
    });

    load();
  };

  /* ---------- 初始化 ---------- */
  function boot() {
    renderNav();
    /* Web 页面注入悬浮 AI 助手入口（移动端无 #app-nav 不注入） */
    if (document.getElementById('app-nav') && !document.querySelector('.float-ai')) {
      var fa = document.createElement('button');
      fa.className = 'float-ai'; fa.title = '打开 AI 智能助手'; fa.textContent = 'AI';
      fa.addEventListener('click', function () { location.href = 'ai-assistant.html'; });
      document.body.appendChild(fa);
    }
    document.addEventListener('org:change', function () { renderNav(); });
    document.addEventListener('auth:change', function () { renderNav(); });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();