/* 初色智校 · 本地 mock 数据（仅本地注入，线上不下载）
   内存数据库 window.__LOCALDB，供 api.js 本地路由读写（M1 主数据 + M2 业务主链 + M3 报表财务）。
   种子含退款对账样例：白梓萱 实收 1230 元 / 13 节，已消 3 节 → 单价 94.62、已消 283.85、可退 946.15。 */
(function () {
  window.__MOCK_LOADED__ = true;
  if (window.__LOCALDB) return;
  window.__LOCALDB = {
    ping: 0,
    points: 10000,
    stats: { inRead: 126, monthRegs: 38, todayAttend: 94, monthTuition: 286400 },

    campuses: [
      { id: 1, code: 'C01', name: '主校区', address: '人民路 88 号', status: '启用' },
      { id: 2, code: 'C02', name: '东城校区', address: '东城大道 12 号', status: '启用' }
    ],
    rooms: [
      { id: 1, name: '舞蹈教室 A', campusName: '主校区', capacity: 20, status: '启用' },
      { id: 2, name: '美术教室 1', campusName: '主校区', capacity: 16, status: '启用' },
      { id: 3, name: '主持教室 B', campusName: '东城校区', capacity: 24, status: '停用' }
    ],
    classes: [
      { id: 1, code: 'CL2026001', name: '中国舞启蒙·周六', subject: 'dance', teacher: '刘敏', capacity: 18, status: 'ongoing', fee: 3200, hours: 32, schedule: '周六 09:00-10:30', weekly: [{ day: 6, start: '09:00', end: '10:30' }] },
      { id: 2, code: 'CL2026002', name: '小主持基础·周日', subject: 'host', teacher: '陈遥', capacity: 20, status: 'enrolling', fee: 1980, hours: 16, schedule: '周日 14:00-15:30', weekly: [{ day: 0, start: '14:00', end: '15:30' }] },
      { id: 3, code: 'CL2026003', name: '美术提高·周三', subject: 'art', teacher: '王一诺', capacity: 16, status: 'ongoing', fee: 1380, hours: 13, schedule: '周三 16:00-17:30', weekly: [{ day: 3, start: '16:00', end: '17:30' }] }
    ],
    teachers: [
      { id: 1, name: '刘敏', phone: '138 0000 1001', subject: 'dance', status: '在职' },
      { id: 2, name: '陈遥', phone: '138 0000 1002', subject: 'host', status: '在职' },
      { id: 3, name: '王一诺', phone: '138 0000 1003', subject: 'art', status: '在职' }
    ],
    students: [
      { id: 1, code: 'XS20260001', name: '白梓萱', gender: 'female', subject: 'art', status: 'active', parentName: '白女士', phone: '189 9037 1168' },
      { id: 2, code: 'XS20260002', name: '陈知遥', gender: 'male', subject: 'host', status: 'active', parentName: '陈先生', phone: '189 9037 2201' },
      { id: 3, code: 'XS20260003', name: '林一诺', gender: 'female', subject: 'dance', status: 'stopped', parentName: '林女士', phone: '189 9037 3302' }
    ],
    parents: [
      { id: 1, name: '白女士', phone: '189 9037 1168', children: '白梓萱', address: '人民路 66 号' },
      { id: 2, name: '陈先生', phone: '189 9037 2201', children: '陈知遥', address: '东城大道 5 号' }
    ],
    enrollments: [
      { id: 1, studentId: 1, classCode: 'CL2026003', joinDate: '2026-08-01', leaveDate: null, source: 'seed' },
      { id: 2, studentId: 2, classCode: 'CL2026002', joinDate: '2026-08-01', leaveDate: null, source: 'seed' },
      { id: 3, studentId: 3, classCode: 'CL2026001', joinDate: '2026-08-01', leaveDate: '2026-09-15', source: 'seed' }
    ],
    registrations: [
      { id: 'BM2026000001', studentId: 1, studentCode: 'XS20260001', studentName: '白梓萱', parentPhone: '189 9037 1168', subject: 'art', classCode: 'CL2026003', teacher: '王一诺', recruitTeacher: '陈遥', regType: 'new', originalFee: 1380, actualFee: 1230, hours: 13, status: 'confirmed', joinDate: '2026-08-01', campusId: 'C01', receiptNo: 'ST202600001', operator: '管理员', createdAt: '2026-08-01', referrer: '', referralBenefit: '' },
      { id: 'BM2026000002', studentId: 2, studentCode: 'XS20260002', studentName: '陈知遥', parentPhone: '189 9037 2201', subject: 'host', classCode: 'CL2026002', teacher: '陈遥', recruitTeacher: '陈遥', regType: 'new', originalFee: 1980, actualFee: 1780, hours: 16, status: 'confirmed', joinDate: '2026-12-01', campusId: 'C01', receiptNo: 'ST202600002', operator: '管理员', createdAt: '2026-12-01', referrer: '白女士', referralBenefit: '赠送 2 课时' }
    ],
    attendances: [
      { id: 1, studentId: 1, studentName: '白梓萱', classCode: 'CL2026003', teacher: '王一诺', date: '2026-08-08', status: 'present', deductLessons: 1, batchId: 'B20260808', revoked: false },
      { id: 2, studentId: 1, studentName: '白梓萱', classCode: 'CL2026003', teacher: '王一诺', date: '2026-08-15', status: 'present', deductLessons: 1, batchId: 'B20260815', revoked: false },
      { id: 3, studentId: 1, studentName: '白梓萱', classCode: 'CL2026003', teacher: '王一诺', date: '2026-08-22', status: 'present', deductLessons: 1, batchId: 'B20260822', revoked: false }
    ],
    transfers: [],

    financePeriods: [{ id: 1, period: '2026-12', status: 'open' }],
    financeSubjects: [
      { id: 1, name: '房租', type: '分摊' },
      { id: 2, name: '工资', type: '分摊' },
      { id: 3, name: '市场推广', type: '分摊' },
      { id: 4, name: '行政办公', type: '分摊' }
    ],
    financeSettings: { mgmtRate: 0.1 },
    financeExpenses: [
      { id: 1, period: '2026-12', subjectId: 1, subjectName: '房租', amount: 12000, alloc: '主校区 100%', status: 'paid', operator: '财务', remark: '' },
      { id: 2, period: '2026-12', subjectId: 3, subjectName: '市场推广', amount: 3000, alloc: '主校区 100%', status: 'pending', operator: '财务', remark: '地推物料' }
    ],
    costRecords: [],
    enrollTargets: [
      { id: 1, month: '2026-12', target: 20, owner: '陈遥' },
      { id: 2, month: '2026-12', target: 15, owner: '刘敏' }
    ],
    referrals: [],
    trials: []
  };
})();