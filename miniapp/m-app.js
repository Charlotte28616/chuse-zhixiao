/* 初色智校 · 移动端 H5 原型公共层：底部 TabBar 渲染（按 data-side / data-page） */
(function () {
  var side = (document.body && document.body.getAttribute('data-side')) || 'teacher';
  var cur = (document.body && document.body.getAttribute('data-page')) || '';
  var TABS = {
    teacher: [
      { p: 'teacher-home', l: '工作台', h: 'teacher-home.html' },
      { p: 'teacher-classes', l: '我的班级', h: 'teacher-classes.html' },
      { p: 'teacher-records', l: '考勤记录', h: 'teacher-records.html' },
      { p: 'teacher-mine', l: '我的', h: 'teacher-mine.html' }
    ],
    parent: [
      { p: 'parent-home', l: '首页', h: 'parent-home.html' },
      { p: 'parent-schedule', l: '课表', h: 'parent-schedule.html' },
      { p: 'parent-lessons', l: '成长', h: 'parent-lessons.html' },
      { p: 'parent-mine', l: '我的', h: 'parent-mine.html' }
    ]
  };
  var tabs = TABS[side] || TABS.teacher;
  var host = document.getElementById('m-tabbar');
  if (host) {
    host.innerHTML = tabs.map(function (t) {
      return '<a class="m-tab' + (t.p === cur ? ' active' : '') + '" href="' + t.h + '">' + t.l + '</a>';
    }).join('');
  }
})();