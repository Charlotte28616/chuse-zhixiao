/* 初色智校 · 字典镜像
   前端下拉唯一来源。生产环境由服务端 /api/dicts 下发覆盖；本地默认内置一套。
   页面禁止硬编码下拉选项，必须走 Dict.options(code)。 */
(function () {
  var DATA = {
    subject: [
      { value: 'host', label: '小主持' },
      { value: 'art', label: '美术' },
      { value: 'dance', label: '中国舞' },
      { value: 'latin', label: '拉丁舞' },
      { value: 'street', label: '街舞' },
      { value: 'calligraphy', label: '书法' }
    ],
    classStatus: [
      { value: 'enrolling', label: '招生中' },
      { value: 'ongoing', label: '在读' },
      { value: 'closed', label: '结班' }
    ],
    attendanceStatus: [
      { value: 'present', label: '正常' },
      { value: 'leave', label: '请假' },
      { value: 'absent', label: '缺课' },
      { value: 'makeup', label: '补课' }
    ],
    regType: [
      { value: 'new', label: '新报' },
      { value: 'renew', label: '续费' }
    ],
    payMethod: [
      { value: 'cash', label: '现金' },
      { value: 'wechat', label: '微信' },
      { value: 'alipay', label: '支付宝' },
      { value: 'card', label: '刷卡' }
    ],
    refundReason: [
      { value: 'stop', label: '停止学习' },
      { value: 'transfer', label: '转班' },
      { value: 'other', label: '其他' }
    ],
    gender: [
      { value: 'male', label: '男' },
      { value: 'female', label: '女' }
    ],
    studentStatus: [
      { value: 'active', label: '在读' },
      { value: 'stopped', label: '停课' },
      { value: 'left', label: '退费离校' }
    ],
    role: [
      { value: 'admin', label: '超级管理员' },
      { value: 'academic', label: '教务管理' },
      { value: 'counselor', label: '前台顾问' },
      { value: 'finance', label: '财务' },
      { value: 'teacher', label: '教师' },
      { value: 'subject_lead', label: '科目负责人' }
    ]
  };

  window.Dict = {
    data: DATA,
    options: function (code) { return (DATA[code] || []).slice(); },
    label: function (code, value) {
      var arr = DATA[code] || [];
      for (var i = 0; i < arr.length; i++) { if (arr[i].value === value) return arr[i].label; }
      return value == null ? '' : String(value);
    },
    codes: function () { return Object.keys(DATA); }
  };
})();