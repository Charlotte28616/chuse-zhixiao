/* 初色智校 · 权限点唯一权威（UMD：前端 <script> 与 Node require 共用同一份）
   前端菜单可见性、角色默认权限、后端接口校验三处全部取本表，禁止各自另写。 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) { module.exports = factory(); }
  else { root.Permissions = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  var PERMISSIONS = [
    { code: 'registrations', name: '报名管理', group: '业务' },
    { code: 'students', name: '学员档案', group: '业务' },
    { code: 'classes', name: '排课管理', group: '业务' },
    { code: 'attendances', name: '考勤管理', group: '业务' },
    { code: 'finance', name: '收费退款', group: '业务' },
    { code: 'reports', name: '报表统计', group: '业务' },
    { code: 'growth', name: '成长档案', group: '业务' },
    { code: 'system', name: '系统管理', group: '配置' },
    { code: 'dicts', name: '字典管理', group: '配置' },
    { code: 'attendances.revoke', name: '考勤撤销', group: '高危' },
    { code: 'finance.audit', name: '报销审核', group: '高危' },
    { code: 'users.manage', name: '账号与角色管理', group: '高危' }
  ];

  var ROLE_DEFS = [
    { code: 'admin', name: '超级管理员', perms: '*' },
    { code: 'counselor', name: '前台顾问', perms: ['registrations', 'students', 'finance'] },
    { code: 'academic', name: '教务管理', perms: ['registrations', 'classes', 'attendances', 'reports'] },
    { code: 'finance', name: '财务', perms: ['finance', 'reports'] },
    { code: 'teacher', name: '教师', perms: ['registrations', 'students', 'attendances'] },
    { code: 'subject_lead', name: '科目负责人', perms: ['registrations', 'students', 'classes', 'attendances', 'reports'], scope: 'subject' }
  ];

  var ALL_CODES = PERMISSIONS.map(function (p) { return p.code; });
  var roleMap = {};
  ROLE_DEFS.forEach(function (r) { roleMap[r.code] = r; });

  return {
    PERMISSIONS: PERMISSIONS,
    ALL_CODES: ALL_CODES,
    roles: function () {
      return ROLE_DEFS.map(function (r) { return { code: r.code, name: r.name, scope: r.scope || 'all' }; });
    },
    roleDef: function (code) { return roleMap[code] || null; },
    rolePerms: function (role) {
      var r = roleMap[role];
      if (!r) return [];
      return r.perms === '*' ? ALL_CODES.slice() : r.perms.slice();
    },
    can: function (role, perm) {
      if (!perm) return true;
      var r = roleMap[role];
      if (!r) return false;
      if (r.perms === '*') return true;
      return r.perms.indexOf(perm) !== -1;
    }
  };
});