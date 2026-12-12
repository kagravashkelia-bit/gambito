/* Componentes visuales y radar de estilo, en JavaScript puro.
   Generan el mismo HTML y las mismas clases CSS que Bits.tsx y Radar.tsx. */
(function (global) {
  'use strict';

  function escapeHtml(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* Helpers de componentes: `children`/`value` son contenido HTML de
     confianza (plantillas propias); los datos de usuario (nombres,
     correos, URLs) deben pasarse SIEMPRE por escapeHtml — se hace así
     en todas las vistas. `tone`/`className` se validan contra lista. */
  var TONES = { neutral: 1, accent: 1, warn: 1, brilliant: 1, best: 1, good: 1, book: 1, inaccuracy: 1, mistake: 1, blunder: 1, danger: 1 };
  function safeTone(tone) { return TONES[tone] ? tone : 'neutral'; }
  function safeClass(cls) {
    return String(cls || '').replace(/[^a-zA-Z0-9 _-]/g, '').trim();
  }
  /* Ancho cuantizado a pasos de 5% → clase CSS, sin style inline (CSP). */
  function barWidthClass(pct) {
    var n = Number(pct);
    if (!isFinite(n)) n = 0;
    var step = Math.max(0, Math.min(100, Math.round(n / 5) * 5));
    return 'bar-fill-w' + step;
  }

  function card(children, className) {
    var cls = safeClass(className);
    return '<div class="card' + (cls ? ' ' + cls : '') + '">' + children + '</div>';
  }

  function badge(children, tone) {
    return '<span class="badge badge-' + safeTone(tone) + '">' + children + '</span>';
  }

  function stat(label, value, hint) {
    return '<div class="stat"><span class="stat-value">' + escapeHtml(value) + '</span>' +
      '<span class="stat-label">' + escapeHtml(label) + '</span>' +
      (hint ? '<span class="stat-hint">' + escapeHtml(hint) + '</span>' : '') + '</div>';
  }

  function scoreBar(label, value) {
    var num = Number(value);
    if (!isFinite(num)) num = 0;
    var pct = Math.max(4, Math.min(100, num));
    return '<div class="score-row"><div class="score-head"><span>' + escapeHtml(label) + '</span>' +
      '<span class="mono">' + num + '</span></div>' +
      '<div class="bar"><div class="bar-fill ' + barWidthClass(pct) + '"></div></div></div>';
  }

  function sectionHead(kicker, title, actionHtml) {
    return '<div class="section-head"><div>' +
      (kicker ? '<p class="kicker">' + escapeHtml(kicker) + '</p>' : '') +
      '<h2>' + escapeHtml(title) + '</h2></div>' + (actionHtml || '') + '</div>';
  }

  function radar(scores, size) {
    size = size || 300;
    var axes = [
      { key: 'aggression', label: 'Ataque' },
      { key: 'tactics', label: 'Táctica' },
      { key: 'opening', label: 'Apertura' },
      { key: 'endgame', label: 'Finales' },
      { key: 'solidity', label: 'Solidez' },
      { key: 'risk', label: 'Riesgo' }
    ];
    var cx = size / 2, cy = size / 2, radius = size * 0.29;
    function angle(i) { return (Math.PI * 2 * i) / axes.length - Math.PI / 2; }
    function point(i, value) {
      var r = (value / 100) * radius;
      return (cx + Math.cos(angle(i)) * r).toFixed(1) + ',' + (cy + Math.sin(angle(i)) * r).toFixed(1);
    }
    var polygon = axes.map(function (a, i) { return point(i, scores[a.key]); }).join(' ');
    var rings = [25, 50, 75, 100];
    /* viewBox con margen lateral: sin el, la etiqueta derecha (Apertura)
       se recortaba en el borde. */
    var html = '<svg viewBox="-16 -8 ' + (size + 32) + ' ' + (size + 16) + '" class="radar" role="img" aria-label="Perfil de estilo">';
    rings.forEach(function (r) {
      var pts = axes.map(function (_, i) {
        var a = angle(i);
        return (cx + Math.cos(a) * ((r / 100) * radius)).toFixed(1) + ',' + (cy + Math.sin(a) * ((r / 100) * radius)).toFixed(1);
      }).join(' ');
      html += '<polygon points="' + pts + '" class="radar-ring"></polygon>';
    });
    axes.forEach(function (_, i) {
      var a = angle(i);
      html += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + Math.cos(a) * radius).toFixed(1) +
        '" y2="' + (cy + Math.sin(a) * radius).toFixed(1) + '" class="radar-spoke"></line>';
    });
    html += '<polygon points="' + polygon + '" class="radar-area"></polygon>';
    axes.forEach(function (a, i) {
      var parts = point(i, scores[a.key]).split(',');
      html += '<circle cx="' + parts[0] + '" cy="' + parts[1] + '" r="3.4" class="radar-dot"></circle>';
    });
    axes.forEach(function (a, i) {
      var ang = angle(i);
      var lx = cx + Math.cos(ang) * (radius + 24);
      var ly = cy + Math.sin(ang) * (radius + 22);
      var anchor = Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end';
      html += '<text x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" class="radar-label" text-anchor="' + anchor +
        '" dominant-baseline="middle">' + escapeHtml(a.label) + '</text>';
    });
    html += '</svg>';
    return html;
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.bits = {
    barWidthClass: barWidthClass,
    escapeHtml: escapeHtml,
    card: card,
    badge: badge,
    stat: stat,
    scoreBar: scoreBar,
    sectionHead: sectionHead,
    radar: radar
  };
})(window);
