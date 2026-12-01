/* 初色智校 · 业务引擎（UMD：前端本地 mock 与 Node 后端共用同一份）
   承载「报名 / 考勤 / 补课 / 转班 / 退费」十条业务规则与三处唯一口径：
   出勤率、单价与班归属、课时余额（由考勤派生，不另存）。
   所有函数操作传入的 db 对象（引用修改），返回结果；校验失败抛带 .biz 的错误。 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) { module.exports = factory(); }
  else { root.Business = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2); }
  function round2(x) { return Math.round((Number(x) || 0) * 100) / 100; }
  function num(x) { var n = Number(x); return isNaN(n) ? 0 : n; }
  function fail(msg, code) { var e = new Error(msg); e.biz = true; e.code = code || 'BIZ'; return e; }

  function arr(db, k) { return db[k] || (db[k] = []); }
  function nextId(list) { var mx = 0; list.forEach(function (x) { var n = parseInt(x.id, 10); if (!isNaN(n) && n > mx) mx = n; }); return mx + 1; }
  function findClass(db, code) { return arr(db, 'classes').filter(function (c) { return c.code === code || String(c.id) === String(code); })[0]; }
  function findStudent(db, id) { return arr(db, 'students').filter(function (s) { return String(s.id) === String(id); })[0]; }
  function findReg(db, id) { return arr(db, 'registrations').filter(function (r) { return String(r.id) === String(id); })[0]; }
  function enrollmentsOf(db, sid) { return arr(db, 'enrollments').filter(function (e) { return String(e.studentId) === String(sid); }); }

  function matchStudent(db, p) {
    var all = arr(db, 'students');
    if (p.studentId) { var a = findStudent(db, p.studentId); if (a) return a; }
    if (p.studentName && p.parentPhone) { var b = all.filter(function (x) { return x.name === p.studentName && x.phone === p.parentPhone; })[0]; if (b) return b; }
    if (p.studentName) { var c = all.filter(function (x) { return x.name === p.studentName; })[0]; if (c) return c; }
    return null;
  }
  function newStudentCode(db) { return 'XS' + new Date().getFullYear() + pad(arr(db, 'students').length + 1, 4); }
  function newRegId(db) { return 'BM' + new Date().getFullYear() + pad(arr(db, 'registrations').length + 1, 6) + String(Date.now()).slice(-3); }

  function isActiveEnrollment(e, date) {
    var after = !e.joinDate || e.joinDate <= date;
    var before = !e.leaveDate || date < e.leaveDate;
    return after && before;
  }

  /* F1 报名：三级匹配建档 → 落单 → 入班（同科目关旧班 / 跨科目并读） */
  function register(db, p) {
    if (!p.studentName || !p.parentPhone || !p.subject || !p.classCode) throw fail('报名需填写：学员姓名、家长电话、科目、班级', 'VALIDATION');
    var joinDate = p.joinDate || today();
    if (joinDate > today()) throw fail('报名日期不能晚于今天', 'FUTURE');
    var cls = findClass(db, p.classCode);
    if (!cls) throw fail('班级不存在', 'NO_CLASS');
    if (cls.subject !== p.subject) throw fail('报名科目与班级科目不一致', 'SUBJECT_MISMATCH');

    var student = matchStudent(db, p);
    if (student) {
      var dup = arr(db, 'registrations').filter(function (r) {
        return r.status === 'confirmed' && r.classCode === p.classCode && String(r.studentId) === String(student.id);
      })[0];
      if (dup) throw fail('该学员已在本班报名，请勿重复报名', 'DUP');
    }
    if (!student) {
      student = { id: nextId(arr(db, 'students')), code: newStudentCode(db), name: p.studentName, gender: p.gender || '', subject: p.subject, status: 'active', parentName: p.parentName || '', phone: p.parentPhone, orgId: p.orgId || '' };
      arr(db, 'students').push(student);
    }

    var reg = {
      id: newRegId(db), studentId: student.id, studentCode: student.code, studentName: p.studentName, parentPhone: p.parentPhone,
      subject: p.subject, classCode: p.classCode, teacher: cls.teacher || p.teacher || '', recruitTeacher: p.recruitTeacher || '',
      regType: p.regType || 'new', originalFee: num(p.originalFee), actualFee: num(p.actualFee), hours: num(p.hours),
      status: 'confirmed', joinDate: joinDate, campusId: p.campusId || '', receiptNo: '', operator: p.operator || '', createdAt: today(), orgId: p.orgId || ''
    };
    arr(db, 'registrations').push(reg);

    var closed = null;
    enrollmentsOf(db, student.id).forEach(function (e) {
      if (isActiveEnrollment(e, joinDate)) {
        var ec = findClass(db, e.classCode);
        if (ec && ec.subject === p.subject && e.classCode !== p.classCode) { e.leaveDate = joinDate; closed = e; }
      }
    });
    arr(db, 'enrollments').push({ id: nextId(arr(db, 'enrollments')), studentId: student.id, classCode: p.classCode, joinDate: joinDate, leaveDate: null, source: 'registration', fromClassCode: closed ? closed.classCode : '', operator: p.operator || '' });
    return reg;
  }

  function issueReceipt(db, regId) {
    var reg = findReg(db, regId); if (!reg) throw fail('报名单不存在', 'NO_REG');
    if (!reg.receiptNo) reg.receiptNo = 'ST' + new Date().getFullYear() + pad(arr(db, 'registrations').length, 5);
    return { receiptNo: reg.receiptNo, reg: reg };
  }

  /* F2 考勤：校验在读/非未来/退费拦截/积分扣减 */
  function recordAttendance(db, p) {
    var cls = findClass(db, p.classCode); if (!cls) throw fail('班级不存在', 'NO_CLASS');
    var date = p.date || today();
    if (date > today()) throw fail('不能登记未来日期的考勤', 'FUTURE');
    var student = findStudent(db, p.studentId); if (!student) throw fail('学员不存在', 'NO_STUDENT');
    if (student.status === 'left') throw fail('该学员已退费离校，请先恢复在读', 'LEFT');
    var en = enrollmentsOf(db, student.id).filter(function (e) { return e.classCode === p.classCode && isActiveEnrollment(e, date); })[0];
    if (!en) throw fail('该学员当日不在班在读，不能登记考勤', 'NOT_IN_CLASS');
    var status = p.status || 'present';
    var deduct = (p.deductLessons != null && p.deductLessons !== '') ? num(p.deductLessons) : (status === 'present' ? 1 : 0);
    if (status === 'makeup' && (p.deductLessons == null || p.deductLessons === '')) deduct = num(p.makeupLessons) || 1;
    var points = (db.points == null) ? 10000 : db.points;
    if (points < 1) throw fail('企业可用积分不足，无法登记考勤', 'NO_POINTS');
    db.points = points - 1;
    var rec = {
      id: nextId(arr(db, 'attendances')), studentId: student.id, studentName: student.name, classCode: p.classCode,
      teacher: p.teacher || cls.teacher || '', date: date, start: p.start || '', status: status, deductLessons: deduct,
      batchId: p.batchId || ('B' + date.replace(/-/g, '')), orgId: p.orgId || '', operator: p.operator || '',
      createdAt: today(), refId: p.refId || '', revoked: false
    };
    arr(db, 'attendances').push(rec);
    return rec;
  }

  function recordBatch(db, p) {
    var list = p.records || [];
    var batchId = 'B' + (p.date || today()).replace(/-/g, '') + String(Date.now()).slice(-4);
    var out = [];
    for (var i = 0; i < list.length; i++) {
      out.push(recordAttendance(db, { classCode: p.classCode, date: p.date, studentId: list[i].studentId, status: list[i].status, teacher: p.teacher, orgId: p.orgId, operator: p.operator, batchId: batchId }));
    }
    return out;
  }

  function revokeAttendance(db, id) {
    var rec = arr(db, 'attendances').filter(function (a) { return String(a.id) === String(id); })[0];
    if (!rec) throw fail('考勤记录不存在', 'NO_ATT');
    if (rec.revoked) throw fail('该考勤已撤销', 'ALREADY_REVOKED');
    rec.revoked = true; rec.revokedAt = today();
    db.points = (db.points == null ? 10000 : db.points) + 1;
    return rec;
  }

  /* F3 缺课补课：缺课名单由考勤派生（absence），补课生成 makeup 考勤 */
  function listAbsences(db, classCode) {
    return arr(db, 'attendances').filter(function (a) {
      return !a.revoked && (a.status === 'absent' || a.status === 'leave') && (!classCode || a.classCode === classCode);
    });
  }
  function recordMakeup(db, p) {
    return recordAttendance(db, { classCode: p.classCode, date: p.date, studentId: p.studentId, status: 'makeup', deductLessons: p.makeupLessons || 1, teacher: p.teacher, orgId: p.orgId, operator: p.operator, refId: p.sourceId || '' });
  }

  /* F4 转班：同科目 + 目标班容量 + 关原班在读 + 开新班在读 */
  function transfer(db, p) {
    var student = findStudent(db, p.studentId); if (!student) throw fail('学员不存在', 'NO_STUDENT');
    var from = findClass(db, p.fromClassCode); var to = findClass(db, p.toClassCode);
    if (!from || !to) throw fail('原班或目标班不存在', 'NO_CLASS');
    if (from.subject !== to.subject) throw fail('转班需同科目', 'SUBJECT_MISMATCH');
    var eff = p.effectiveDate || today();
    var en = enrollmentsOf(db, student.id).filter(function (e) { return e.classCode === p.fromClassCode && isActiveEnrollment(e, eff); })[0];
    if (!en) throw fail('学员在原班无有效在读', 'NOT_IN_CLASS');
    var inTo = arr(db, 'enrollments').filter(function (e) { return e.classCode === p.toClassCode && isActiveEnrollment(e, eff); }).length;
    if (to.capacity && inTo >= to.capacity) throw fail('目标班已满', 'FULL');
    en.leaveDate = eff;
    arr(db, 'enrollments').push({ id: nextId(arr(db, 'enrollments')), studentId: student.id, classCode: p.toClassCode, joinDate: eff, leaveDate: null, source: 'transfer', fromClassCode: p.fromClassCode, operator: p.operator || '' });
    var t = { id: nextId(arr(db, 'transfers')), studentId: student.id, studentName: student.name, fromClassCode: p.fromClassCode, toClassCode: p.toClassCode, effectiveDate: eff, status: 'done', operator: p.operator || '', createdAt: today() };
    arr(db, 'transfers').push(t);
    return t;
  }

  /* 课时余额（由考勤派生） */
  function paidLessons(db, sid) {
    var total = 0;
    arr(db, 'registrations').forEach(function (r) { if (String(r.studentId) === String(sid) && r.status === 'confirmed') total += num(r.hours); });
    return total;
  }
  function consumedLessons(db, sid, classCode) {
    var used = 0;
    arr(db, 'attendances').forEach(function (a) {
      if (a.revoked) return;
      if (String(a.studentId) !== String(sid)) return;
      if (classCode && a.classCode !== classCode) return;
      if (a.status === 'present' || a.status === 'makeup') used += num(a.deductLessons);
    });
    return used;
  }
  function balance(db, sid) { return paidLessons(db, sid) - consumedLessons(db, sid); }

  /* F5 退费：单价 = 实收 ÷ 实缴课时；可退 = 实收 - 已消费 */
  function refundPreview(db, regId) {
    var reg = findReg(db, regId); if (!reg) throw fail('报名单不存在', 'NO_REG');
    var price = reg.hours ? reg.actualFee / reg.hours : 0;
    var used = consumedLessons(db, reg.studentId, reg.classCode);
    var usedFee = round2(used * price);
    var refundable = round2(num(reg.actualFee) - usedFee);
    return { price: round2(price), usedLessons: used, usedFee: usedFee, refundable: refundable, actualFee: num(reg.actualFee) };
  }
  function refund(db, p) {
    var reg = findReg(db, p.regId); if (!reg) throw fail('报名单不存在', 'NO_REG');
    if (reg.status === 'refunded') throw fail('该报名单已退费', 'ALREADY');
    var preview = refundPreview(db, p.regId);
    var amount = (p.amount != null && p.amount !== '') ? num(p.amount) : preview.refundable;
    if (amount !== preview.refundable && !p.remark) throw fail('手工修改退费金额时必须填写备注', 'NEED_REMARK');
    if (amount < 0 || amount > preview.actualFee) throw fail('退费金额不合理', 'AMOUNT');
    reg.status = 'refunded';
    reg.refund = { amount: round2(amount), reason: p.reason || 'other', remark: p.remark || '', operator: p.operator || '', time: today() };
    if (p.exitClass) {
      enrollmentsOf(db, reg.studentId).forEach(function (e) { if (e.classCode === reg.classCode && !e.leaveDate) e.leaveDate = today(); });
    }
    var activeRegs = arr(db, 'registrations').filter(function (r) { return String(r.studentId) === String(reg.studentId) && r.status === 'confirmed'; });
    if (activeRegs.length === 0 && (p.reason === 'stop' || p.reason === '停止学习')) {
      var s = findStudent(db, reg.studentId); if (s) s.status = 'left';
      enrollmentsOf(db, reg.studentId).forEach(function (e) { if (!e.leaveDate) e.leaveDate = today(); });
    }
    return reg;
  }

  /* 出勤率：应到=记录条数，实到=正常+补课（唯一口径） */
  function attendanceRate(db, classCode) {
    var recs = arr(db, 'attendances').filter(function (a) { return !a.revoked && (!classCode || a.classCode === classCode); });
    var should = recs.length;
    var actual = recs.filter(function (a) { return a.status === 'present' || a.status === 'makeup'; }).length;
    return { should: should, actual: actual, rate: should ? round2(actual / should * 100) : 0 };
  }

  /* 名册：指定班级 + 日期（asOf）下在读的学员 */
  function roster(db, classCode, date) {
    date = date || today();
    return arr(db, 'enrollments').filter(function (e) {
      return e.classCode === classCode && isActiveEnrollment(e, date);
    }).map(function (e) { return findStudent(db, e.studentId); }).filter(Boolean);
  }

  /* ===== M2/M3 扩展：转班撤销 / 课消统计 / 报表 / 财务（与前端共用同一份口径） ===== */
  function listTransfers(db) { return arr(db, 'transfers').slice(); }

  function undoTransfer(db, id) {
    var t = arr(db, 'transfers').filter(function (x) { return String(x.id) === String(id); })[0];
    if (!t) throw fail('转班记录不存在', 'NO_TRANSFER');
    if (t.status === 'undone') throw fail('该转班已撤销', 'ALREADY_UNDONE');
    arr(db, 'enrollments').forEach(function (e) {
      if (String(e.studentId) !== String(t.studentId)) return;
      if (e.classCode === t.toClassCode && e.joinDate === t.effectiveDate) e.leaveDate = t.effectiveDate;
      if (e.classCode === t.fromClassCode && e.leaveDate === t.effectiveDate) e.leaveDate = null;
    });
    t.status = 'undone';
    return t;
  }

  /* 课消统计：单价 = 实收 ÷ 实缴课时；已消费 = 可用考勤 × 单价 */
  function tuitionStats(db, classCode) {
    var regs = arr(db, 'registrations').filter(function (r) { return r.status === 'confirmed' && (!classCode || r.classCode === classCode); });
    var rows = regs.map(function (reg) {
      var price = reg.hours ? num(reg.actualFee) / num(reg.hours) : 0;
      var used = consumedLessons(db, reg.studentId, reg.classCode);
      var usedFee = round2(used * price);
      var cls = findClass(db, reg.classCode) || {};
      return {
        regId: reg.id, studentId: reg.studentId, studentName: reg.studentName,
        classCode: reg.classCode, classLabel: cls.name || reg.classCode, subject: reg.subject,
        hours: num(reg.hours), used: used, remain: Math.max(num(reg.hours) - used, 0),
        price: round2(price), actualFee: num(reg.actualFee), usedFee: usedFee, remainFee: round2(num(reg.actualFee) - usedFee)
      };
    });
    var sum = { actualFee: 0, usedFee: 0, remainFee: 0, hours: 0, used: 0, remain: 0 };
    rows.forEach(function (r) { sum.actualFee += r.actualFee; sum.usedFee += r.usedFee; sum.remainFee += r.remainFee; sum.hours += r.hours; sum.used += r.used; sum.remain += r.remain; });
    sum.actualFee = round2(sum.actualFee); sum.usedFee = round2(sum.usedFee); sum.remainFee = round2(sum.remainFee);
    return { rows: rows, sum: sum };
  }

  function monthOf(d) { return (d || '').slice(0, 7); }
  function thisMonth() { return today().slice(0, 7); }

  function blueprintKpi(db) {
    var students = arr(db, 'students');
    var regs = arr(db, 'registrations');
    var tm = thisMonth();
    var inRead = students.filter(function (s) { return s.status === 'active'; }).length;
    var monthRegs = regs.filter(function (r) { return r.status === 'confirmed' && monthOf(r.joinDate) === tm; });
    var monthIncome = 0; monthRegs.forEach(function (r) { monthIncome += num(r.actualFee); });
    var rate = attendanceRate(db, '');
    var refunds = regs.filter(function (r) { return r.status === 'refunded'; });
    var totalRegs = regs.length || 1;
    return {
      inRead: inRead, monthRegs: monthRegs.length, monthIncome: round2(monthIncome),
      attendanceRate: rate.rate, refundRate: round2(refunds.length / totalRegs * 100),
      totalStudents: students.length, totalClasses: arr(db, 'classes').length
    };
  }

  function trendByMonth(db, n) {
    n = n || 6;
    var regs = arr(db, 'registrations'); var map = {};
    regs.forEach(function (r) {
      var m = monthOf(r.joinDate); if (!m) return;
      var o = map[m] || (map[m] = { month: m, count: 0, income: 0 });
      o.count++; o.income += num(r.actualFee);
    });
    return Object.keys(map).sort().slice(-n).map(function (k) { return map[k]; });
  }
  function blueprintAggregate(db) { return { trend: trendByMonth(db, 6), kpi: blueprintKpi(db), tuition: tuitionStats(db, '').sum }; }

  function enrollTargetProgress(db) {
    var regs = arr(db, 'registrations');
    return arr(db, 'enrollTargets').map(function (t) {
      var actual = regs.filter(function (r) { return r.status === 'confirmed' && monthOf(r.joinDate) === t.month; }).length;
      return { id: t.id, month: t.month, owner: t.owner, target: num(t.target), actual: actual, rate: t.target ? round2(actual / t.target * 100) : 0 };
    });
  }

  function referralAnalysis(db) {
    var rows = arr(db, 'registrations').filter(function (r) { return r.referrer; }).map(function (r) {
      return { id: r.id, referrer: r.referrer, studentName: r.studentName, benefit: r.referralBenefit || '', joinDate: r.joinDate, status: r.status };
    });
    return { rows: rows, total: rows.length };
  }

  function financeOverview(db, period) {
    period = period || thisMonth();
    var expenses = arr(db, 'financeExpenses').filter(function (e) { return !period || e.period === period; });
    var regs = arr(db, 'registrations').filter(function (r) { return r.status === 'confirmed' && monthOf(r.joinDate) === period; });
    var income = 0; regs.forEach(function (r) { income += num(r.actualFee); });
    var expense = 0, paid = 0;
    expenses.forEach(function (e) { expense += num(e.amount); if (e.status === 'paid') paid += num(e.amount); });
    return { period: period, income: round2(income), expense: round2(expense), paid: round2(paid), profit: round2(income - expense), expenses: expenses };
  }

  /* GIS 分布：按家长通讯地址前缀聚合（不接真实地理编码，示意热力） */
  function gisDistribution(db) {
    var parents = arr(db, 'parents');
    var map = {};
    parents.forEach(function (p) {
      var addr = p.address || '未知地址';
      var key = addr.slice(0, 6) || '未知地址';
      var o = map[key] || (map[key] = { area: key, count: 0 });
      o.count++;
    });
    return {
      points: parents.map(function (p) { return { name: p.name, address: p.address || '' }; }),
      groups: Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.count - a.count; })
    };
  }

  return {
    today: today, round2: round2,
    register: register, issueReceipt: issueReceipt,
    recordAttendance: recordAttendance, recordBatch: recordBatch, revokeAttendance: revokeAttendance,
    listAbsences: listAbsences, recordMakeup: recordMakeup,
    transfer: transfer, refundPreview: refundPreview, refund: refund,
    balance: balance, paidLessons: paidLessons, consumedLessons: consumedLessons,
    attendanceRate: attendanceRate, roster: roster,
    listTransfers: listTransfers, undoTransfer: undoTransfer,
    tuitionStats: tuitionStats, blueprintKpi: blueprintKpi, blueprintAggregate: blueprintAggregate,
    enrollTargetProgress: enrollTargetProgress, referralAnalysis: referralAnalysis, financeOverview: financeOverview, gisDistribution: gisDistribution,
    findStudent: findStudent, findReg: findReg, findClass: findClass, enrollmentsOf: enrollmentsOf
  };
});