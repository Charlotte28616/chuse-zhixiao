/* 初色智校 · AI 可视化组件（纯 SVG，无第三方库）
   AiViz.skeleton / line / radar / dtw / bars / timeline / confidence */
window.AiViz = (function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  function skeleton(pose, opts) {
    opts = opts || {};
    var edges = opts.edges || (window.AI_DATA && window.AI_DATA.EDGES) || [];
    var color = opts.color || '#2E7D50';
    var w = opts.stroke || 2.2;
    var parts = '';
    edges.forEach(function (e) {
      var a = pose[e[0]], b = pose[e[1]];
      if (!a || !b) return;
      parts += '<line x1="' + (a[0] * 100) + '" y1="' + (a[1] * 100) + '" x2="' + (b[0] * 100) + '" y2="' + (b[1] * 100) + '" stroke="' + color + '" stroke-width="' + w + '" stroke-linecap="round" vector-effect="non-scaling-stroke"/>';
    });
    for (var k in pose) {
      var p = pose[k];
      var cc = (opts.conf && opts.conf[k] != null && opts.conf[k] < 0.6) ? '#9aa0a6' : color;
      parts += '<circle cx="' + (p[0] * 100) + '" cy="' + (p[1] * 100) + '" r="1.6" fill="' + cc + '" vector-effect="non-scaling-stroke"/>';
    }
    return '<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:100%">' + parts + '</svg>';
  }

  function line(series, opts) {
    opts = opts || {};
    var W = 320, H = 130, pad = 20;
    var all = []; series.forEach(function (s) { s.data.forEach(function (d) { all.push(d.v); }); });
    var max = Math.max.apply(null, all), min = Math.min.apply(null, all);
    var maxT = 0; series.forEach(function (s) { s.data.forEach(function (d) { if (d.t > maxT) maxT = d.t; }); });
    function X(t) { return pad + (t / (maxT || 1)) * (W - 2 * pad); }
    function Y(v) { return H - pad - ((v - min) / ((max - min) || 1)) * (H - 2 * pad); }
    var grid = '';
    for (var g = 0; g <= 4; g++) { var gy = pad + g * (H - 2 * pad) / 4; grid += '<line x1="' + pad + '" y1="' + gy.toFixed(1) + '" x2="' + (W - pad) + '" y2="' + gy.toFixed(1) + '" stroke="rgba(120,90,60,.14)"/>'; }
    var lines = series.map(function (s) { var pts = s.data.map(function (d) { return X(d.t).toFixed(1) + ',' + Y(d.v).toFixed(1); }).join(' '); return '<polyline fill="none" stroke="' + s.color + '" stroke-width="2" points="' + pts + '"/>'; }).join('');
    var legend = series.map(function (s) { return '<span style="font-size:11px;color:' + s.color + '">● ' + esc(s.name) + '</span>'; }).join(' ');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:140px">' + grid + lines + '</svg>' +
      '<div style="display:flex;gap:14px;justify-content:center;margin-top:2px">' + legend + '</div>';
  }

  function radar(values, labels, opts) {
    opts = opts || {};
    var W = 240, H = 220, cx = 120, cy = 105, R = 78, n = labels.length;
    function pt(i, r) { var ang = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]; }
    var rings = '';
    [0.25, 0.5, 0.75, 1].forEach(function (k) { var ps = []; for (var i = 0; i < n; i++) { var q = pt(i, R * k); ps.push(q[0].toFixed(1) + ',' + q[1].toFixed(1)); } rings += '<polygon points="' + ps.join(' ') + '" fill="none" stroke="rgba(120,90,60,.18)"/>'; });
    var axes = ''; for (var i = 0; i < n; i++) { var q = pt(i, R); axes += '<line x1="' + cx + '" y1="' + cy + '" x2="' + q[0].toFixed(1) + '" y2="' + q[1].toFixed(1) + '" stroke="rgba(120,90,60,.2)"/>'; }
    var poly = values.map(function (v, i) { var q = pt(i, R * Math.max(0, Math.min(100, v)) / 100); return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ');
    var labs = labels.map(function (l, i) { var q = pt(i, R + 15); return '<text x="' + q[0].toFixed(1) + '" y="' + q[1].toFixed(1) + '" font-size="11" text-anchor="middle" fill="#5b5349">' + esc(l) + '</text>'; }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;max-width:260px;height:auto;display:block;margin:0 auto">' + rings + axes + '<polygon points="' + poly + '" fill="rgba(194,69,28,.22)" stroke="#C2451C" stroke-width="2"/>' + labs + '</svg>';
  }

  function dtw(d) {
    var n = d.n, m = d.m, path = d.path || [], W = 280, H = 210, pad = 16;
    function X(i) { return pad + (i / n) * (W - 2 * pad); }
    function Y(j) { return H - pad - (j / m) * (H - 2 * pad); }
    var grid = '';
    for (var a = 0; a <= n; a += Math.max(1, Math.ceil(n / 8))) grid += '<line x1="' + X(a).toFixed(1) + '" y1="' + Y(0) + '" x2="' + X(a).toFixed(1) + '" y2="' + Y(m) + '" stroke="rgba(120,90,60,.12)"/>';
    for (var b = 0; b <= m; b += Math.max(1, Math.ceil(m / 8))) grid += '<line x1="' + X(0) + '" y1="' + Y(b).toFixed(1) + '" x2="' + X(n) + '" y2="' + Y(b).toFixed(1) + '" stroke="rgba(120,90,60,.12)"/>';
    var pts = path.map(function (p) { return X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1); }).join(' ');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;max-width:320px;display:block;margin:0 auto">' + grid + '<polyline points="' + pts + '" fill="none" stroke="#C2451C" stroke-width="2"/></svg>';
  }

  function bars(items, opts) {
    opts = opts || {};
    var max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1]));
    return '<div>' + items.map(function (i) {
      var pct = (i.value / max * 100);
      return '<div style="margin-bottom:8px"><div style="display:flex;justify-content:space-between;font-size:12px"><span>' + esc(i.label) + '</span><span class="num">' + (i.text != null ? esc(i.text) : i.value) + '</span></div><div class="progress ' + (opts.cls || '') + '" style="margin-top:3px"><i style="width:' + pct + '%"></i></div></div>';
    }).join('') + '</div>';
  }

  function timeline(errors, duration) {
    var marks = errors.map(function (e) {
      var left = (e.t / duration * 100).toFixed(1);
      var c = e.severity === 'major' ? '#BC3B2A' : '#C98A1F';
      return '<button class="ai-tl-mark" data-t="' + e.t + '" style="left:' + left + '%;background:' + c + '" title="' + esc(e.name) + ' @' + e.t + 's"></button>';
    }).join('');
    return '<div class="ai-timeline"><div class="ai-tl-bar"></div>' + marks + '</div>';
  }

  function confidence(arr) {
    return '<div style="display:flex;gap:3px;align-items:flex-end;height:46px">' + arr.map(function (v) {
      var h = Math.max(4, Math.round(v * 46)); var c = v >= 0.85 ? '#2E7D50' : (v >= 0.6 ? '#C98A1F' : '#BC3B2A');
      return '<div title="' + (v * 100).toFixed(0) + '%" style="flex:1;height:' + h + 'px;background:' + c + ';border-radius:2px;opacity:.85"></div>';
    }).join('') + '</div>';
  }

  return { esc: esc, skeleton: skeleton, line: line, radar: radar, dtw: dtw, bars: bars, timeline: timeline, confidence: confidence };
})();