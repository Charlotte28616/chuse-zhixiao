/* 初色智校 · AI 统一 API 封装
   - 默认走演示数据（window.AI_DATA），返回 { ok, demo:true, data }，页面需标注「演示数据」。
   - 接入真实后端：AiApi.setBase('/api'); AiApi.useReal(true);
     敏感 Key 一律放服务端，前端不写任何 Key。 */
window.AiApi = (function () {
  var cfg = { base: '', real: false };
  function demo(data) { return Promise.resolve({ ok: true, demo: true, data: data }); }
  function real(path, method, body) {
    return fetch(cfg.base + path, {
      method: method || 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.json(); });
  }
  function A() { return window.AI_DATA; }

  function matchAnswer(text) {
    var t = String(text || '');
    var base = { question: t };
    if (t.indexOf('考勤率') >= 0) return base && Object.assign(base, { type: 'attendance', answer: '白梓萱最近 30 天出勤率为 96%，出勤 24 / 应到 25 次，状态良好。', card: { title: '白梓萱', lines: ['出勤率 96%', '应到 25 · 实到 24', '最近缺勤 1 次（请假）'] } });
    if (t.indexOf('缺勤') >= 0) return Object.assign(base, { type: 'absent', answer: '今天共有 2 名学生缺勤：陈知遥（请假）、林一诺（缺课）。', card: { title: '今日缺勤', lines: ['陈知遥 · 请假', '林一诺 · 缺课'] } });
    if (t.indexOf('动作评分') >= 0 || t.indexOf('评分') >= 0) return Object.assign(base, { type: 'score', answer: '白梓萱最近一次舞蹈动作评分为 82 分（姿态 78 / 节奏 88 / 连贯 80 / 完成 83）。', card: { title: '最近评分', lines: ['综合 82', '姿态 78 · 节奏 88', '连贯 80 · 完成 83'] } });
    if (t.indexOf('加强') >= 0) return Object.assign(base, { type: 'weak', answer: '白梓萱最需要加强的是「右臂外展定位」，历史识别中该动作偏差偏高。', card: { title: '待加强动作', lines: ['右臂外展定位', '左膝伸展方向'] } });
    if (t.indexOf('本周') >= 0 || t.indexOf('上周') >= 0) return Object.assign(base, { type: 'compare', answer: '本周较上周综合评分提升 2 分（80 → 82），主要来自节奏与连贯性提升。', card: { title: '周对比', lines: ['上周 80', '本周 82', '↑ 2 分'] } });
    if (t.indexOf('总结') >= 0) return Object.assign(base, { type: 'summary', answer: '本次课整体完成度 83%，学生节奏感突出；建议下场加强右臂定位与躯干稳定。', card: { title: '课堂总结', lines: ['完成度 83%', '优点：节奏感', '待改：右臂定位'] } });
    return Object.assign(base, { type: 'unknown', answer: '（演示应答）已收到问题：「' + t + '」。接入华为云 MaaS 大模型后将给出基于真实数据的回答。', card: { title: '演示数据', lines: ['后端未接入，当前为演示应答'] } });
  }

  return {
    setBase: function (b) { cfg.base = b; },
    useReal: function (v) { cfg.real = !!v; },
    isReal: function () { return cfg.real; },

    getStandardActions: function () { return cfg.real ? real('/ai/actions') : demo(A().standardActions); },
    saveStandardAction: function (obj) {
      if (cfg.real) return real('/ai/actions' + (obj.id ? '/' + obj.id : ''), obj.id ? 'PUT' : 'POST', obj);
      var list = A().standardActions;
      if (obj.id) { for (var i = 0; i < list.length; i++) if (list[i].id === obj.id) list[i] = Object.assign(list[i], obj); }
      else { obj.id = 'A' + String(Date.now()).slice(-4); obj.usageCount = 0; list.push(obj); }
      return demo(obj);
    },
    deleteStandardAction: function (id) {
      if (cfg.real) return real('/ai/actions/' + id, 'DELETE');
      var list = A().standardActions; for (var i = 0; i < list.length; i++) if (list[i].id === id) { list.splice(i, 1); break; }
      return demo({ id: id, deleted: true });
    },

    submitAnalysis: function (payload) {
      if (cfg.real) return real('/ai/analysis', 'POST', payload);
      return demo({ taskId: 'T' + String(Date.now()).slice(-6), status: 'queued', progress: 0, payload: payload || {} });
    },
    getAnalysis: function (id) { return cfg.real ? real('/ai/analysis/' + id) : demo(A().analysis); },
    getSkeleton: function (id, who) { return demo(who === 'teacher' ? A().teacherPose : A().studentPose); },

    getReport: function (id) { return cfg.real ? real('/ai/reports/' + id) : demo(A().report); },
    saveReport: function (r) { if (cfg.real) return real('/ai/reports/' + (r.id || ''), 'PUT', r); return demo(r); },
    publishReport: function (id) { if (cfg.real) return real('/ai/reports/' + id + '/publish', 'POST'); return demo({ id: id, status: 'published' }); },

    getGrowth: function (studentId) { return cfg.real ? real('/ai/growth/' + studentId) : demo(A().growth); },

    askQuestion: function (text) { if (cfg.real) return real('/ai/qa', 'POST', { question: text }); return demo(matchAnswer(text)); },
    getQuickQuestions: function () { return demo(A().quickQuestions); },

    getDevices: function () { return cfg.real ? real('/ai/devices') : demo(A().devices); }
  };
})();