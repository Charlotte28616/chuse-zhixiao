/* 初色智校 · AI 演示数据（仅本地/演示用；页面统一标注「演示数据」）
   所有识别精度、评分、实验结果均来自此演示数据，真实后端接入后由 ai-api.js 切换。 */
window.AI_DATA = (function () {
  var KP = {
    nose: [.50, .14], lShoulder: [.42, .29], rShoulder: [.58, .29], lElbow: [.35, .44], rElbow: [.65, .44],
    lWrist: [.30, .60], rWrist: [.70, .60], lHip: [.44, .55], rHip: [.56, .55], lKnee: [.42, .72], rKnee: [.58, .72],
    lAnkle: [.41, .90], rAnkle: [.59, .90]
  };
  var EDGES = [['nose', 'lShoulder'], ['nose', 'rShoulder'], ['lShoulder', 'rShoulder'], ['lShoulder', 'lElbow'], ['lElbow', 'lWrist'], ['rShoulder', 'rElbow'], ['rElbow', 'rWrist'], ['lShoulder', 'lHip'], ['rShoulder', 'rHip'], ['lHip', 'rHip'], ['lHip', 'lKnee'], ['lKnee', 'lAnkle'], ['rHip', 'rKnee'], ['rKnee', 'rAnkle']];
  function pose(off) { var p = {}; for (var k in KP) { var o = (off && off[k]) || [0, 0]; p[k] = [+(KP[k][0] + o[0]).toFixed(3), +(KP[k][1] + o[1]).toFixed(3)]; } return p; }

  var teacherPose = pose({});
  var studentPose = pose({ rElbow: [-.05, .05], rWrist: [-.12, .09], lKnee: [.04, 0], lAnkle: [.05, 0] });

  function curve(base, amp, phase, noise) {
    var out = [];
    for (var i = 0; i <= 40; i++) {
      var t = +(i * 0.5).toFixed(1);
      var v = base + amp * Math.sin(i / 6 + phase) + (noise ? Math.sin(i * 1.7 + phase) * noise : 0);
      out.push({ t: t, v: +v.toFixed(1) });
    }
    return out;
  }

  var errors = [
    { t: 8.5, name: '右臂外展不足', joint: '右肘', stdAngle: 92, stuAngle: 124, deviation: 32, confidence: 0.91, severity: 'major', advice: '降低右前臂高度，肘关节保持 90°±10°，配合节拍缓慢展开。' },
    { t: 13.0, name: '左膝内扣', joint: '左膝', stdAngle: 170, stuAngle: 152, deviation: 18, confidence: 0.86, severity: 'minor', advice: '左腿伸展时膝盖对准脚尖方向，避免内扣。' },
    { t: 18.5, name: '躯干前倾', joint: '躯干', stdAngle: 8, stuAngle: 20, deviation: 12, confidence: 0.78, severity: 'minor', advice: '保持核心收紧、躯干直立，减少前倾。' }
  ];

  return {
    KP: KP, EDGES: EDGES,
    teacherPose: teacherPose, studentPose: studentPose,
    teacherAngles: curve(95, 20, 0, 0),
    studentAngles: curve(112, 16, 0.6, 3),
    standardActions: [
      { id: 'A001', name: '中国舞·基本手位', dance: 'dance', difficulty: '初级', usageCount: 36, desc: '强调手位与身体协调', weights: { arm: 0.4, leg: 0.2, torso: 0.3, foot: 0.1 }, scoreWeights: { posture: 0.4, rhythm: 0.25, flow: 0.2, completion: 0.15 } },
      { id: 'A002', name: '中国舞·云手', dance: 'dance', difficulty: '中级', usageCount: 22, desc: '上肢连贯划圆', weights: { arm: 0.5, leg: 0.1, torso: 0.3, foot: 0.1 }, scoreWeights: { posture: 0.35, rhythm: 0.25, flow: 0.25, completion: 0.15 } },
      { id: 'A003', name: '街舞·Wave 波浪', dance: 'street', difficulty: '高级', usageCount: 11, desc: '身体波浪传导', weights: { arm: 0.35, leg: 0.2, torso: 0.35, foot: 0.1 }, scoreWeights: { posture: 0.3, rhythm: 0.3, flow: 0.25, completion: 0.15 } }
    ],
    analysis: {
      id: 'AN2026120101', student: '白梓萱', className: '中国舞启蒙·周六', action: '中国舞·基本手位', recordedAt: '2026-12-01 10:20', duration: 20,
      scores: { overall: 82, posture: 78, rhythm: 88, flow: 80, completion: 83 }, coverage: 0.92,
      jointDeviations: [{ joint: '右肘', dev: 32 }, { joint: '左膝', dev: 18 }, { joint: '躯干', dev: 12 }, { joint: '左腕', dev: 9 }, { joint: '右髋', dev: 6 }],
      radar: { posture: 78, rhythm: 88, flow: 80, completion: 83 },
      experiments: [{ version: 'v1 Baseline', accuracy: 0.81, f1: 0.78 }, { version: 'v2 +置信度滤波', accuracy: 0.87, f1: 0.84 }, { version: 'v3 +双权重DTW', accuracy: 0.93, f1: 0.91 }],
      confidence: [0.95, 0.92, 0.88, 0.90, 0.93, 0.85, 0.82, 0.94, 0.91, 0.89, 0.80, 0.86, 0.90],
      weightDist: [{ label: '手臂', value: 0.4 }, { label: '腿部', value: 0.2 }, { label: '躯干', value: 0.3 }, { label: '足部', value: 0.1 }],
      dtw: { n: 40, m: 38, path: [[0, 0], [2, 1], [4, 3], [6, 5], [8, 7], [11, 9], [14, 12], [17, 15], [20, 18], [23, 21], [26, 24], [30, 27], [34, 31], [37, 34], [39, 37]] }
    },
    errors: errors,
    report: {
      id: 'RP2026120101', student: '白梓萱', className: '中国舞启蒙·周六', action: '中国舞·基本手位', date: '2026-12-01',
      overall: 82, abilities: { posture: 78, rhythm: 88, flow: 80, completion: 83 },
      strengths: '上肢控制稳定，节奏感好，云手动作连贯。',
      problems: '右臂外展角度偏大，左膝偶有内扣。',
      advice: '重点练习右臂 90° 定位与左腿伸展方向控制。',
      homework: '每日 3 组「手臂定位」静态保持训练，配合节拍器慢速练习云手。',
      history: [{ date: '2026-10-15', score: 74 }, { date: '2026-11-01', score: 77 }, { date: '2026-11-18', score: 80 }, { date: '2026-12-01', score: 82 }],
      status: 'draft', reviewed: false
    },
    growth: {
      student: '白梓萱', totalHours: 126, attendanceRate: 96, className: '中国舞启蒙·周六',
      scoresTrend: [{ date: '10-15', score: 74 }, { date: '11-01', score: 77 }, { date: '11-18', score: 80 }, { date: '12-01', score: 82 }],
      radar: { posture: 78, rhythm: 88, flow: 80, completion: 83 },
      lessons: [{ date: '2026-12-01', title: '中国舞·基本手位', score: 82, published: true }, { date: '2026-11-18', title: '中国舞·云手', score: 80, published: true }, { date: '2026-11-11', title: '中国舞·手位组合', score: 77, published: false }]
    },
    devices: [
      { id: 'cam1', type: 'camera', name: '内置摄像头', status: 'connected' },
      { id: 'cam2', type: 'camera', name: 'USB Camera 2K', status: 'connected' },
      { id: 'mic1', type: 'microphone', name: '阵列麦克风', status: 'connected' },
      { id: 'spk1', type: 'speaker', name: '智能音响 S1', status: 'online', note: '独立联网音响（预留通信接口，非蓝牙）' }
    ],
    quickQuestions: [
      '查询白梓萱最近的考勤率',
      '今天有哪些学生缺勤',
      '查询白梓萱最近的舞蹈动作评分',
      '白梓萱最需要加强的舞蹈动作',
      '对比白梓萱本周与上周的学习表现',
      '总结本次课程的教学情况'
    ]
  };
})();