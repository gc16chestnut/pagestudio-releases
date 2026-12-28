// PageStudio — picture and shape effects, picture adjustments and gradient fills.
// Loaded by the editor and by the print/PDF window, so what you see is what prints.
//
// o.effects = { shadow, glow, softEdge, reflection, bevel, rotate3d }   (any object but lines)
// o.adjust  = { brightness, contrast, sharpness, saturation, temperature, transparency, recolor }   (pictures)
// o.fillGradient = { type: 'linear' | 'radial', angle, stops: [[0..1, '#hex', opacity]] }   (shapes, text boxes)
'use strict';
(function () {
  const FX = (window.PSFX = {});
  const n = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
  const sid = (o, k) => 'fx' + k + String(o.id).replace(/[^a-z0-9]/gi, '');
  const hexRgb = (hex) => {
    const m = String(hex || '#000').replace('#', '');
    const v = m.length === 3 ? m.split('').map(c => c + c).join('') : m.padEnd(6, '0');
    return [parseInt(v.slice(0, 2), 16) || 0, parseInt(v.slice(2, 4), 16) || 0, parseInt(v.slice(4, 6), 16) || 0];
  };
  const rgba = (hex, a) => { const [r, g, b] = hexRgb(hex); return `rgba(${r}, ${g}, ${b}, ${a})`; };
  FX.hexRgb = hexRgb;

  // ------------------------------------------------------------------ picture adjustments (SVG filter on the picture)
  const isAdjusted = (a) => a && (n(a.brightness) || n(a.contrast) || n(a.sharpness) || (a.saturation != null && a.saturation !== 100) ||
    (a.temperature && a.temperature !== 6500) || a.recolor);
  FX.isAdjusted = isAdjusted;

  /** Colour temperature (K) as RGB multipliers relative to daylight (6500 K). */
  function tempGain(k) {
    const t = PS.clamp(k || 6500, 1500, 15000) / 100;
    const f = (t) => {
      let r, g, b;
      if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
      else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); b = 255; }
      return [r, g, b].map(v => PS.clamp(v, 0, 255));
    };
    const c = f(t), d = f(65);
    return c.map((v, i) => v / d[i]);
  }

  /** SVG <filter> markup for a picture's adjustments, or '' when there are none. */
  FX.adjustFilterSvg = (o, id) => {
    const a = o.adjust;
    if (!isAdjusted(a)) return '';
    const parts = [];
    const b = n(a.brightness) / 100, c = n(a.contrast) / 100;
    // Recolor first works on the picture's own colors
    if (a.recolor) {
      const rc = a.recolor;
      if (rc.kind === 'gray' || rc.kind === 'bw' || rc.kind === 'dark' || rc.kind === 'light') {
        parts.push('<feColorMatrix type="saturate" values="0"/>');
      }
      if (rc.kind === 'duo') {
        // Publisher's Recolor: grey = Rec.709 luminance, then black -> the chosen colour, white -> white (validated against Publisher's own export, mean error ~1.5/255)
        const [r0, g0, b0] = hexRgb(rc.color || '#003300').map(v => v / 255);
        const row = (c) => `${PS.round((1 - c) * 0.2126, 4)} ${PS.round((1 - c) * 0.7152, 4)} ${PS.round((1 - c) * 0.0722, 4)} 0 ${PS.round(c, 4)}`;
        parts.push(`<feColorMatrix type="matrix" values="${row(r0)}  ${row(g0)}  ${row(b0)}  0 0 0 1 0"/>`);
      }
      if (rc.kind === 'duo' && rc.washout) parts.push('<feComponentTransfer><feFuncR type="linear" slope="0.35" intercept="0.65"/><feFuncG type="linear" slope="0.35" intercept="0.65"/><feFuncB type="linear" slope="0.35" intercept="0.65"/></feComponentTransfer>');
      if (rc.kind === 'sepia') parts.push('<feColorMatrix type="matrix" values="0.393 0.769 0.189 0 0  0.349 0.686 0.168 0 0  0.272 0.534 0.131 0 0  0 0 0 1 0"/>');
      if (rc.kind === 'washout') parts.push('<feComponentTransfer><feFuncR type="linear" slope="0.35" intercept="0.62"/><feFuncG type="linear" slope="0.35" intercept="0.62"/><feFuncB type="linear" slope="0.35" intercept="0.62"/></feComponentTransfer>');
      if (rc.kind === 'bw') {
        const th = PS.clamp(n(rc.level, 50), 1, 99) / 100;
        const steps = 20, tv = Array.from({ length: steps }, (_, i) => ((i + 0.5) / steps >= th ? 1 : 0)).join(' ');
        parts.push(`<feComponentTransfer><feFuncR type="discrete" tableValues="${tv}"/><feFuncG type="discrete" tableValues="${tv}"/><feFuncB type="discrete" tableValues="${tv}"/></feComponentTransfer>`);
      }
      if (rc.kind === 'dark' || rc.kind === 'light') {
        // Duotone: shadows go to the color (dark) or the color goes to white (light)
        const [r, g, bb] = hexRgb(rc.color || '#4f3420').map(v => v / 255);
        const tab = (v) => (rc.kind === 'dark' ? `0 ${PS.round(v, 3)} ${PS.round(Math.min(1, v + 0.5), 3)}` : `${PS.round(v, 3)} ${PS.round(v + (1 - v) * 0.6, 3)} 1`);
        parts.push(`<feComponentTransfer><feFuncR type="table" tableValues="${tab(r)}"/><feFuncG type="table" tableValues="${tab(g)}"/><feFuncB type="table" tableValues="${tab(bb)}"/></feComponentTransfer>`);
      }
    }
    if (a.saturation != null && a.saturation !== 100) parts.push(`<feColorMatrix type="saturate" values="${PS.round(a.saturation / 100, 3)}"/>`);
    if (a.temperature && a.temperature !== 6500) {
      const [r, g, bl] = tempGain(a.temperature);
      parts.push(`<feColorMatrix type="matrix" values="${PS.round(r, 3)} 0 0 0 0  0 ${PS.round(g, 3)} 0 0 0  0 0 ${PS.round(bl, 3)} 0 0  0 0 0 1 0"/>`);
    }
    if (b || c) {
      // Contrast around middle grey, then brightness, like Office's Brightness/Contrast
      const slope = c >= 0 ? 1 + c * 2 : 1 + c;
      const intercept = 0.5 - 0.5 * slope + b * 0.6;
      const f = `type="linear" slope="${PS.round(slope, 3)}" intercept="${PS.round(intercept, 3)}"`;
      parts.push(`<feComponentTransfer><feFuncR ${f}/><feFuncG ${f}/><feFuncB ${f}/></feComponentTransfer>`);
    }
    const s = n(a.sharpness) / 100;
    if (s > 0) {
      const k = PS.round(s * 1.5, 3), ctr = PS.round(1 + 4 * k, 3);
      parts.push(`<feConvolveMatrix order="3" preserveAlpha="true" kernelMatrix="0 ${-k} 0 ${-k} ${ctr} ${-k} 0 ${-k} 0"/>`);
    } else if (s < 0) {
      parts.push(`<feGaussianBlur stdDeviation="${PS.round(-s * 3, 2)}"/>`);
    }
    return `<filter id="${id}" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">${parts.join('')}</filter>`;
  };

  // ------------------------------------------------------------------ shape and picture effects
  const hasEffects = (e) => e && (e.shadow || e.glow || n(e.softEdge) > 0 || e.reflection || e.bevel || e.rotate3d);
  FX.hasEffects = hasEffects;

  const BEVELS = {
    circle: { blur: 2.2, scale: 4, exp: 18 }, relaxed: { blur: 3.5, scale: 3, exp: 14 }, cross: { blur: 1.2, scale: 5, exp: 25 },
    cool: { blur: 1.6, scale: 6, exp: 30 }, angle: { blur: 0.8, scale: 6, exp: 22 }, soft: { blur: 5, scale: 2.5, exp: 10 },
    divot: { blur: 2.5, scale: -4, exp: 16 }, riblet: { blur: 1, scale: 3, exp: 30 }, hard: { blur: 0.6, scale: 8, exp: 28 }, art: { blur: 3, scale: 5, exp: 20 },
  };
  FX.BEVELS = BEVELS;
  const bevelSvg = (id, bv) => {
    const p = BEVELS[bv.kind] || BEVELS.circle;
    const size = n(bv.size, 6) / 6;
    return `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="${PS.round(p.blur * size, 2)}" result="b"/>
      <feSpecularLighting in="b" surfaceScale="${p.scale}" specularConstant="0.9" specularExponent="${p.exp}" lighting-color="#ffffff" result="s"><feDistantLight azimuth="225" elevation="40"/></feSpecularLighting>
      <feComposite in="s" in2="SourceAlpha" operator="in" result="so"/>
      <feDiffuseLighting in="b" surfaceScale="${p.scale}" diffuseConstant="1" lighting-color="#ffffff" result="d"><feDistantLight azimuth="225" elevation="50"/></feDiffuseLighting>
      <feComposite in="d" in2="SourceAlpha" operator="in" result="do"/>
      <feComposite in="SourceGraphic" in2="do" operator="arithmetic" k1="0.85" k2="0.25" k3="0" k4="0" result="lit"/>
      <feComposite in="lit" in2="so" operator="arithmetic" k1="0" k2="1" k3="0.8" k4="0"/>
    </filter>`;
  };

  /** CSS for a soft-edge mask (rectangles, rounded rectangles or ovals). */
  const softMask = (o, pt) => {
    if (o.frame === 'ellipse' || o.kind === 'ellipse') return `radial-gradient(closest-side, #000 calc(100% - ${pt * 1.33}pt), transparent 100%)`;
    return `linear-gradient(to right, transparent, #000 ${pt}pt, #000 calc(100% - ${pt}pt), transparent), linear-gradient(to bottom, transparent, #000 ${pt}pt, #000 calc(100% - ${pt}pt), transparent)`;
  };

  /** Add effects to an object's rendered element (called by PS.renderObject). */
  FX.apply = (el, o) => {
    if (!el || o.type === 'line') return el;
    const defs = [];
    const filters = [];
    // Picture adjustments go on the picture itself
    if (o.type === 'image') {
      const img = el.querySelector('img');
      const a = o.adjust;
      if (img && isAdjusted(a)) {
        const id = sid(o, 'a');
        defs.push(FX.adjustFilterSvg(o, id));
        img.style.filter = `url(#${id})`;
      }
      if (img && a && n(a.transparency) > 0) img.style.opacity = String(PS.round(1 - a.transparency / 100, 3));
    }
    const e = o.effects;
    if (hasEffects(e)) {
      if (e.bevel) { const id = sid(o, 'b'); defs.push(bevelSvg(id, e.bevel)); filters.push(`url(#${id})`); }
      if (e.glow) {
        const g = e.glow, size = n(g.size, 8);
        filters.push(`drop-shadow(0 0 ${PS.round(size * 0.5, 2)}pt ${rgba(g.color || '#c39a4a', n(g.opacity, 0.6))})`);
        filters.push(`drop-shadow(0 0 ${PS.round(size * 0.25, 2)}pt ${rgba(g.color || '#c39a4a', n(g.opacity, 0.6))})`);
      }
      if (e.shadow) {
        const s = e.shadow;
        if (s.inner) {
          // Inner shadow: an inset shadow over the content
          const ov = document.createElement('div');
          ov.className = 'ps-fx-inner';
          Object.assign(ov.style, { position: 'absolute', inset: '0', pointerEvents: 'none', borderRadius: o.frame === 'ellipse' || o.kind === 'ellipse' ? '50%' : (o.radius || 0) + 'pt',
            boxShadow: `inset ${n(s.x, 3)}pt ${n(s.y, 3)}pt ${n(s.blur, 6)}pt ${rgba(s.color || '#000000', n(s.opacity, 0.45))}` });
          el.append(ov);
        } else if (s.shapeOnly && o.type === 'text' && el.querySelector('.ps-compound')) {   // drawn with its border
        } else if (s.shapeOnly && o.type === 'text' && o.stroke && o.strokeWidth) {
          // Imported from Publisher: an unfilled box casts the shadow of its outline, not of the words in it
          const ov = document.createElement('div');
          ov.className = 'ps-fx-line';
          Object.assign(ov.style, { position: 'absolute', inset: '0', pointerEvents: 'none', transform: `translate(${n(s.x, 3)}pt, ${n(s.y, 3)}pt)`,
            outline: el.style.outline.replace(o.stroke, rgba(s.color || '#000000', n(s.opacity, 0.4))), outlineOffset: el.style.outlineOffset });
          ov.style.outlineColor = rgba(s.color || '#000000', n(s.opacity, 0.4));
          el.prepend(ov);
        } else if (s.shapeOnly && o.type === 'shape' && el.querySelector('svg')) {
          const sv = el.querySelector('svg');
          sv.style.filter = `drop-shadow(${n(s.x, 3)}pt ${n(s.y, 3)}pt ${n(s.blur, 4)}pt ${rgba(s.color || '#000000', n(s.opacity, 0.4))})`; sv.style.overflow = 'visible';
        } else {
          filters.push(`drop-shadow(${n(s.x, 3)}pt ${n(s.y, 3)}pt ${n(s.blur, 4)}pt ${rgba(s.color || '#000000', n(s.opacity, 0.4))})`);
        }
      }
      if (n(e.softEdge) > 0) {
        const target = el.querySelector('.ps-img-wrap') || el.querySelector('svg') || el;
        const m = softMask(o, n(e.softEdge));
        target.style.maskImage = m; target.style.webkitMaskImage = m;
        target.style.maskComposite = 'intersect'; target.style.webkitMaskComposite = 'source-in';
      }
      if (e.reflection) {
        const r = e.reflection;
        el.style.webkitBoxReflect = `below ${n(r.distance, 0)}pt linear-gradient(to bottom, rgba(0, 0, 0, ${n(r.opacity, 0.5)}), transparent ${PS.clamp(n(r.size, 50), 5, 100)}%)`;
      }
      if (e.rotate3d) {
        const t = e.rotate3d;
        const base = el.style.transform || '';
        el.style.transform = `${base} perspective(${n(t.perspective, 900)}px) rotateX(${n(t.x)}deg) rotateY(${n(t.y)}deg) rotateZ(${n(t.z)}deg)`.trim();
      }
    }
    if (filters.length) el.style.filter = filters.join(' ');
    if (defs.length) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
      svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      svg.innerHTML = `<defs>${defs.join('')}</defs>`;
      el.prepend(svg);
    }
    return el;
  };

  // ------------------------------------------------------------------ gradient and picture fills
  /** SVG paint for a shape: returns { defs, fill } where fill is a color or url(#id). */
  // BorderArt (Publisher's decorative borders): a motif repeated around the edge of a box, picture or shape
  const MOTIF = {
    stars: (c) => `<path d="M4 .8 L5 3 L7.4 3.2 L5.6 4.8 L6.2 7.2 L4 5.9 L1.8 7.2 L2.4 4.8 L.6 3.2 L3 3 Z" fill="${c}"/>`,
    hearts: (c) => `<path d="M4 7 C-1 3.5 1 .5 3 1.3 C3.6 1.6 3.9 2 4 2.3 C4.1 2 4.4 1.6 5 1.3 C7 .5 9 3.5 4 7 Z" fill="${c}"/>`,
    crosses: (c) => `<path d="M3.2 .6h1.6v2.2h2.2v1.6H4.8v3H3.2v-3H1V2.8h2.2z" fill="${c}"/>`,
    diamonds: (c) => `<path d="M4 .6 L7 4 L4 7.4 L1 4Z" fill="${c}"/>`,
    dots: (c) => `<circle cx="4" cy="4" r="2.2" fill="${c}"/>`,
    scallops: (c) => `<path d="M0 6 A4 4 0 0 1 8 6" fill="none" stroke="${c}" stroke-width="1.2"/>`,
    zigzag: (c) => `<path d="M0 6 L2 2 L4 6 L6 2 L8 6" fill="none" stroke="${c}" stroke-width="1.2"/>`,
    leaves: (c) => `<path d="M1 7 C1 2 4 1 7 1 C7 5 5 7 1 7Z" fill="${c}"/>`,
    checks: (c) => `<rect x="0" y="0" width="4" height="4" fill="${c}"/><rect x="4" y="4" width="4" height="4" fill="${c}"/>`,
    stripes: (c) => `<path d="M-1 5 L5 -1 M3 9 L9 3" stroke="${c}" stroke-width="2"/>`,
    waves: (c) => `<path d="M0 4 Q2 0 4 4 T8 4" fill="none" stroke="${c}" stroke-width="1.2"/>`,
    squares: (c) => `<rect x="1.5" y="1.5" width="5" height="5" fill="none" stroke="${c}" stroke-width="1.2"/>`,
  };
  FX.BORDER_ART = Object.keys(MOTIF);
  // PageStudio's 164 BorderArt styles (original drawings, tools/build-borderart-original.js) live in borderart-catalog.js, loaded the first time they are needed
  FX.loadBorderCatalog = () => {
    if (window.PSBA) return Promise.resolve(window.PSBA);
    if (FX._baLoading) return FX._baLoading;
    return (FX._baLoading = new Promise((res) => {
      const sc = document.createElement('script'); sc.src = 'borderart-catalog.js';
      sc.onload = () => res(window.PSBA || []); sc.onerror = () => res([]);
      document.head.appendChild(sc);
    }));
  };
  FX.catalogBorderArt = (e, color) => ({ type: 'pub', cat: true, name: e.n, svg: e.v, slice: e.c, repeatH: e.h ? 'round' : 'stretch', repeatV: e.w ? 'round' : 'stretch', size: e.s || 12, color: color || null });
  FX.catalogThumb = (e) => 'data:image/svg+xml;utf8,' + encodeURIComponent(e.v);

  /** BorderArt picker: a searchable gallery of all the styles (like Publisher's BorderArt dialog). pick(art|null) is called on choice. */
  FX.borderArtPicker = (current, pick) => {
    const el = (tag, css, txt) => { const n = document.createElement(tag); if (css) n.style.cssText = css; if (txt != null) n.textContent = txt; return n; };
    const back = el('div', 'position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:99999;display:flex;align-items:center;justify-content:center');
    const box = el('div', 'background:#fff;border-radius:8px;width:min(860px,94vw);height:min(640px,88vh);display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.4);font:13px Segoe UI,sans-serif');
    const head = el('div', 'display:flex;gap:10px;align-items:center;padding:10px 14px;border-bottom:1px solid #ddd');
    head.appendChild(el('b', 'font-size:15px', 'BorderArt'));
    const q = el('input', 'flex:1;padding:5px 8px;border:1px solid #bbb;border-radius:4px'); q.placeholder = 'Search styles'; head.appendChild(q);
    const none = el('button', 'padding:4px 12px', 'No border art'); const close = el('button', 'padding:4px 12px', 'Close');
    head.append(none, close);
    const grid = el('div', 'flex:1;overflow:auto;padding:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px;align-content:start');
    box.append(head, grid); back.appendChild(box); document.body.appendChild(back);
    const done = () => back.remove();
    close.onclick = done; back.onmousedown = (e) => { if (e.target === back) done(); };
    none.onclick = () => { done(); pick(null); };
    q.focus();
    const card = (label, imgUrl, onpick, sel) => {
      const c = el('div', 'cursor:pointer;text-align:center;font-size:11px;padding:4px;border-radius:6px;border:2px solid ' + (sel ? '#2b7bd8' : 'transparent'));
      const t = el('div', 'height:66px;margin:2px 6px 4px;box-sizing:border-box;border-style:solid;border-color:#888;background:#fff');
      if (imgUrl) { t.style.borderWidth = '14px'; t.style.borderImage = imgUrl; } else t.style.borderWidth = '2px';
      c.append(t, el('div', null, label)); c.onclick = () => { done(); onpick(); };
      c.onmouseenter = () => { c.style.background = '#eef5ff'; }; c.onmouseleave = () => { c.style.background = ''; };
      return c;
    };
    const fill = (list) => {
      const f = q.value.trim().toLowerCase();
      grid.textContent = '';
      for (const m of FX.BORDER_ART) {
        const nm = m[0].toUpperCase() + m.slice(1);
        if (f && !nm.toLowerCase().includes(f)) continue;
        const css = FX.borderArtCss({ borderArt: { type: m, color: '#444', size: 12 } });
        grid.appendChild(card(nm, css && css.img, () => pick({ type: m, size: 12 }), current && current.type === m));
      }
      for (const e of list) {
        if (f && !e.n.toLowerCase().includes(f)) continue;
        grid.appendChild(card(e.n, `url("${FX.catalogThumb(e)}") ${e.c} ${e.h ? 'round' : 'stretch'} ${e.w ? 'round' : 'stretch'}`, () => pick(FX.catalogBorderArt(e)), current && current.name === e.n));
      }
    };
    grid.appendChild(el('div', 'color:#666', 'Loading…'));
    FX.loadBorderCatalog().then((list) => { fill(list); q.oninput = () => fill(list); });
  };
  FX.borderArtCss = (o) => {
    const a = o.borderArt; if (!a || (!MOTIF[a.type] && a.type !== 'pub')) return null;
    const c = a.color || o.stroke || '#000000';
    if (a.type === 'pub') {   // a pattern read from the .pub file itself (its 8 pieces already laid out as a 3x3 picture)
      if (!a.svg) return null;
      const svg = a.cat && a.color ? a.svg.split('#000000').join(a.color) : a.svg;   // catalog patterns: the black parts take the chosen colour
      return { width: (a.size || 12) + 'pt', img: `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") ${a.slice || 100} ${a.repeatH || 'round'} ${a.repeatV || 'round'}` };
    }
    let cells = '';
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (!(i === 1 && j === 1)) cells += `<g transform='translate(${i * 8} ${j * 8})'>${MOTIF[a.type](c)}</g>`;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'>${cells}</svg>`;
    return { width: (a.size || 12) + 'pt', img: `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") 8 round` };
  };
  // Pattern fills (Publisher's "Pattern" fill): a small repeating tile of two colours
  const PAT = {
    dots: (f) => `<circle cx="2" cy="2" r="1" fill="${f}"/><circle cx="6" cy="6" r="1" fill="${f}"/>`,
    hLines: (f) => `<rect y="3" width="8" height="2" fill="${f}"/>`,
    vLines: (f) => `<rect x="3" width="2" height="8" fill="${f}"/>`,
    diagUp: (f) => `<path d="M-1 7 L1 9 M0 8 L8 0 M7 9 L9 7" stroke="${f}" stroke-width="1.4"/>`,
    diagDown: (f) => `<path d="M-1 1 L1 -1 M0 0 L8 8 M7 -1 L9 1" stroke="${f}" stroke-width="1.4"/>`,
    cross: (f) => `<rect y="3" width="8" height="2" fill="${f}"/><rect x="3" width="2" height="8" fill="${f}"/>`,
    diagCross: (f) => `<path d="M0 0 L8 8 M8 0 L0 8" stroke="${f}" stroke-width="1.2"/>`,
    checker: (f) => `<rect width="4" height="4" fill="${f}"/><rect x="4" y="4" width="4" height="4" fill="${f}"/>`,
    light: (f) => `<rect width="1" height="1" fill="${f}"/><rect x="4" y="4" width="1" height="1" fill="${f}"/>`,
    dark: (f) => `<rect width="8" height="8" fill="${f}"/><rect x="0" y="0" width="3" height="3" fill="__bg"/><rect x="4" y="4" width="3" height="3" fill="__bg"/>`,
  };
  FX.PATTERNS = Object.keys(PAT);
  FX.patternSvg = (p) => {
    const fg = p.fg || '#000000', bg = p.bg || '#ffffff';
    const inner = (PAT[p.type] || PAT.dots)(fg).replace(/__bg/g, bg);
    return `<rect width="8" height="8" fill="${bg}"/>${inner}`;
  };
  FX.patternCss = (p) => ({ backgroundImage: `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='8' height='8' viewBox='0 0 8 8'>${FX.patternSvg(p)}</svg>`)}")`, backgroundSize: '8px 8px', backgroundRepeat: 'repeat', backgroundColor: p.bg || '#ffffff' });
  FX.shapePaint = (o, doc) => {
    if (o.fillPattern) { const id = sid(o, 'pt'); return { defs: `<pattern id="${id}" patternUnits="userSpaceOnUse" width="8" height="8">${FX.patternSvg(o.fillPattern)}</pattern>`, fill: `url(#${id})` }; }
    if (o.fillImage && o.fillTile && doc && doc.assets && doc.assets[o.fillImage]) {
      const id = sid(o, 'p');
      return { defs: `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${PS.round(o.fillTile.w, 2)}" height="${PS.round(o.fillTile.h, 2)}"><image href="${PS.assetUrl(doc, o.fillImage)}" width="${PS.round(o.fillTile.w, 2)}" height="${PS.round(o.fillTile.h, 2)}" preserveAspectRatio="none"/></pattern>`, fill: `url(#${id})` };
    }
    if (o.fillImage && doc && doc.assets && doc.assets[o.fillImage]) {
      const id = sid(o, 'p');
      return { defs: `<pattern id="${id}" patternContentUnits="objectBoundingBox" width="1" height="1"><image href="${PS.assetUrl(doc, o.fillImage)}" width="1" height="1" preserveAspectRatio="xMidYMid slice"/></pattern>`, fill: `url(#${id})` };
    }
    const g = o.fillGradient;
    if (!g || !g.stops || g.stops.length < 2) return { defs: '', fill: o.fill || 'none' };
    const id = sid(o, 'g');
    const stops = g.stops.map(([p, c, a]) => `<stop offset="${PS.round(p, 4)}" stop-color="${c}" stop-opacity="${a == null ? 1 : a}"/>`).join('');
    if (g.type === 'radial') return { defs: `<radialGradient id="${id}" cx="${n(g.cx, 0.5)}" cy="${n(g.cy, 0.5)}" r="0.7">${stops}</radialGradient>`, fill: `url(#${id})` };
    return { defs: `<linearGradient id="${id}" gradientTransform="rotate(${n(g.angle, 90)} 0.5 0.5)">${stops}</linearGradient>`, fill: `url(#${id})` };
  };
  /** CSS background for a gradient-filled text box. */
  FX.cssGradient = (g) => {
    if (!g || !g.stops || g.stops.length < 2) return null;
    const st = g.stops.map(([p, c, a]) => `${a == null || a >= 1 ? c : rgba(c, a)} ${PS.round(p * 100, 2)}%`).join(', ');
    return g.type === 'radial' ? `radial-gradient(circle at ${n(g.cx, 0.5) * 100}% ${n(g.cy, 0.5) * 100}%, ${st})` : `linear-gradient(${n(g.angle, 90) + 90}deg, ${st})`;
  };

  // ------------------------------------------------------------------ what Publisher can't keep
  /** Names of features in a document that a .pub file can't store as they are. */
  FX.unsupportedInPub = (doc) => {
    const found = new Set();
    const lists = [doc.master.objects, doc.scratch.objects, ...doc.pages.map(p => p.objects)];
    for (const list of lists) for (const o of list) {
      const e = o.effects || {};
      if (e.glow) found.add('glow');
      if (e.reflection) found.add('reflections');
      if (n(e.softEdge) > 0) found.add('soft edges');
      if (e.bevel) found.add('bevels');
      if (e.rotate3d) found.add('3-D rotation');
      if (e.shadow && o.type === 'image') found.add('picture shadows');
      if (o.type === 'image' && isAdjusted(o.adjust)) found.add('picture corrections and recoloring');
      if (o.type === 'image' && o.artistic) found.add('artistic effects');
      if (o.type === 'image' && o.cutAsset) found.add('removed backgrounds');
      if (o.type === 'image' && o.adjust && n(o.adjust.transparency) > 0) found.add('picture transparency');
      if (o.fillGradient) found.add('gradient fills');
      if (o.fillImage) found.add('picture fills');
      if (o.textFit === 'grow') found.add('“grow text box to fit”');
      if (o.textDirection === 'vertical') found.add('vertical text');
      if (o.html && /background-color/.test(o.html)) found.add('text highlighting');
      if (o.html && /text-shadow|-webkit-text-stroke|font-feature-settings|font-variant-ligatures|font-variant-numeric/.test(o.html)) found.add('WordArt text effects and typography');
    }
    return [...found];
  };
  /** Does this object need to go into a .pub file as a picture to keep its look? */
  FX.needsFlatten = (o) => {
    if (o.type === 'line') return false;
    const e = o.effects || {};
    if (e.glow || e.reflection || n(e.softEdge) > 0 || e.bevel || e.rotate3d) return true;
    if (o.type === 'image' && e.shadow) return true;
    if (o.type === 'shape' && (o.fillGradient || o.fillImage)) return true;
    return false;
  };
})();

// WordArt imported from .pub files: text bent to Publisher's preset shapes (Office shape types 136-175), with its outline,
// gradient, shadow and 3-D depth. The text stays text (drawn many times through small clipped, sheared windows), so it
// prints as sharply as any other text and uses whatever fonts the computer has.
(() => {
  const PS = window.PS;
  const WA = (window.WordArt = {});
  const B = (a, b, c, d) => (u) => { const v = 1 - u; return a * v * v * v + 3 * b * u * v * v + 3 * c * u * u * v + d * u * u * u; };
  const L = (...p) => (u) => { const k = Math.min(p.length - 2, Math.floor(u * (p.length - 1))), t = u * (p.length - 1) - k; return p[k] + (p[k + 1] - p[k]) * t; };
  const arc = (u) => Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
  const twice = (f) => (u) => (u < 0.5 ? f(u * 2) : f(u * 2 - 1));
  // adjust handle when the file doesn't give one (in 1/21600ths of the shape)
  const DEF = { 137: 4800, 138: 10800, 139: 10800, 140: 5400, 141: 16200, 152: 9931, 153: 9931, 154: 9600, 155: 9600, 156: 2809, 157: 2809, 158: 1404, 159: 1404, 160: 2945, 161: 4000,
    162: 14700, 163: 6000, 164: 6900, 165: 12600, 168: 7200, 169: 7200, 170: 7200, 171: 7200, 172: 12000, 173: 9600, 174: 14400, 175: 7200 };
  /** Top and bottom edge of the text (0 = top of the box, 1 = bottom) at each point across, for the presets made of two edges. */
  WA.edges = (t, adj) => {
    const a = (adj == null ? (DEF[t] || 0) : adj) / 21600;
    const f = [];
    switch (t) {
      case 137: f.push(L(a, 0, 0, a), L(1 - a, 1, 1, 1 - a)); break;
      case 138: f.push(L(a, 0, a), L(1, 1)); break;
      case 139: f.push(L(0, 0), L(a, 1, a)); break;
      case 140: f.push(L(a, 0, a), L(1, 1 - a, 1)); break;
      case 141: f.push(L(0, 1 - a, 0), L(a, 1, a)); break;
      case 152: f.push(B(a, a * 1.25, a * 0.75, 0), B(1 - a * 0.375, 1 + a * 0.125, 1 + a * 0.125, 1 - a * 0.375)); break;
      case 153: f.push(B(0, a * 0.75, a * 1.25, a), B(1 - a * 0.375, 1 + a * 0.125, 1 + a * 0.125, 1 - a * 0.375)); break;
      case 154: f.push(L((1 - a) / 4, 0), L(1, a)); break;
      case 155: f.push(L(0, (1 - a) / 4), L(a, 1)); break;
      case 156: case 157: { const k = a * 10 / 3, s = t === 156 ? 1 : -1; f.push(B(a, a - k * s, a + k * s, a), B(1 - a, 1 - a - k * s, 1 - a + k * s, 1 - a)); break; }
      case 158: case 159: { const k = a * 10 / 3, s = t === 158 ? 1 : -1; f.push(twice(B(a, a - k * s, a + k * s, a)), twice(B(1 - a, 1 - a - k * s, 1 - a + k * s, 1 - a))); break; }
      case 160: f.push(B(a, -a / 3, -a / 3, a), B(1 - a, 1 + a / 3, 1 + a / 3, 1 - a)); break;
      case 161: f.push(B(0, a * 4 / 3, a * 4 / 3, 0), B(1, 1 - a * 4 / 3, 1 - a * 4 / 3, 1)); break;
      case 162: { const c = a + (1 - a) * 4 / 3; f.push(L(0, 0), B(a, c, c, a)); break; }
      case 163: { const c = 1 - (1 - a) * 4 / 3; f.push(L(0, 0), B(1, c, c, 1)); break; }
      case 164: f.push(B(a, -a / 3, -a / 3, a), L(1, 1)); break;
      case 165: f.push(B(0, a * 4 / 3, a * 4 / 3, 0), L(1, 1)); break;
      case 168: f.push(L(0, a), L(1, 1 - a)); break;
      case 169: f.push(L(a, 0), L(1 - a, 1)); break;
      case 172: f.push(L(a, 0), L(1, 1 - a)); break;
      case 173: f.push(L(0, 1 - a), L(a, 1)); break;
      case 174: { const k = 1 - a; f.push((u) => k * (1 - arc(u)), (u) => 1 - k * arc(u)); break; }
      case 175: f.push((u) => a * arc(u), (u) => 1 - a + a * arc(u)); break;
      default: f.push(L(0, 0), L(1, 1));
    }
    return f;
  };
  /** Where a point of the flat text block (u across, v down, both 0-1) goes in the box (0-w, 0-h). */
  WA.map = (wa, w, h) => {
    const t = wa.preset, adj = wa.adj || [];
    if (t >= 148 && t <= 151) {   // fanned out between two circles
      const deg = adj[0] != null ? adj[0] / 65536 : t === 149 ? 0 : t === 150 ? -179 : 180;
      const inner = Math.min(0.95, Math.max(0.02, (adj[1] != null ? adj[1] : 5400) / 10800));
      const half = t === 148 || t === 149;
      const cx = w / 2, cy = t === 148 ? h : t === 149 ? 0 : h / 2, rx = w / 2, ry = half ? h : h / 2;
      let a0, a1;
      if (t === 148) { a0 = deg; a1 = 540 - deg; } else if (t === 149) { a0 = 180 - deg; a1 = deg; } else { a0 = ((deg % 360) + 360) % 360; a1 = 720 - a0; if (a1 - a0 > 360) a1 -= 360; if (a1 <= a0) a1 += 360; }
      return (u, v) => { const g = (a0 + (a1 - a0) * u) * Math.PI / 180, r = t === 149 ? inner + (1 - inner) * v : 1 - (1 - inner) * v; return [cx + rx * r * Math.cos(g), cy + ry * r * Math.sin(g)]; };
    }
    if (t === 170 || t === 171) {
      const a = (adj[0] != null ? adj[0] : 7200) / 21600;
      return (u, v) => { const k = t === 170 ? a * (1 - v) : a * v; return [w * (k + (1 - 2 * k) * u), h * v]; };
    }
    const [top, bot] = WA.edges(t, adj[0]);
    return (u, v) => { const y0 = top(u); return [w * u, h * (y0 + (bot(u) - y0) * v)]; };
  };

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let ctx = null;
  const shade = (hex, k) => { const m = /^#?([0-9a-f]{6})/i.exec(hex || ''); if (!m) return hex; const n = parseInt(m[1], 16); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(c => Math.max(0, Math.min(255, Math.round(c * k))).toString(16).padStart(2, '0')).join(''); };

  /** The WordArt as SVG markup for an object of o.w x o.h points, or null if there is nothing to draw. */
  WA.svg = (o) => {
    const wa = o.wordArt, w = Math.max(1, o.w), h = Math.max(1, o.h);
    const lines = String(wa.text || '').split(/\r\n|\r|\n|\u000b/);
    while (lines.length > 1 && !lines[lines.length - 1].trim()) lines.pop();
    while (lines.length > 1 && !lines[0].trim()) lines.shift();
    if (!lines.some(t => t.trim())) return null;
    const id = 'wa' + String(o.id).replace(/[^a-z0-9]/gi, '');
    const bold = !!(wa.flags & 0x20), italic = !!(wa.flags & 0x10);
    const family = PS.fontStack ? PS.fontStack(wa.font || 'Arial') : (wa.font || 'Arial');
    ctx = ctx || document.createElement('canvas').getContext('2d');
    ctx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}100px ${family}`;
    const LH = (() => { const m = ctx.measureText('Hg'); return (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) || 120; })();
    // Publisher stretches the ink of the whole block to fill the box, and every line to the full width
    const ms = lines.map(t => { const m = ctx.measureText(t.trim() || ' '); return { l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent, w: m.width }; });
    let yTop = Infinity, yBot = -Infinity;
    ms.forEach((m, i) => { if (!lines[i].trim()) return; yTop = Math.min(yTop, i * LH - m.a); yBot = Math.max(yBot, i * LH + m.d); });
    const sy = h / Math.max(1, yBot - yTop);
    const fontAttr = `font-family="${esc(family)}" font-size="100"${bold ? ' font-weight="bold"' : ''}${italic ? ' font-style="italic"' : ''} style="white-space:pre"`;
    const mats = [];   // each line's own matrix, so a gradient over the whole piece can be undone back into it
    const flat = lines.map((t, i) => {
      if (!t.trim()) return '';
      const m = ms[i], sx = w / Math.max(1, m.r - m.l);
      mats[i] = [sx, sy, -m.l * sx, (i * LH - yTop) * sy];
      return `<g transform="matrix(${sx.toFixed(5)} 0 0 ${sy.toFixed(5)} ${(-m.l * sx).toFixed(3)} ${((i * LH - yTop) * sy).toFixed(3)})"><text FILL${i} ${fontAttr} stroke-width="STROKE${i}">${esc(t.trim())}</text></g>`;
    });
    const flatFor = (sw, paintId) => flat.map((g, i) => { const m = ms[i], sx = w / Math.max(1, m.r - m.l); return g.replace('FILL' + i, paintId ? `fill="url(#${paintId}${i})"` : '').replace('STROKE' + i, (sw / Math.sqrt(sx * sy)).toFixed(3)); }).join('');

    const F0 = WA.map(wa, w, h);
    const d3 = wa.d3;
    // 3-D: turn the flat text a little and look at it from Publisher's viewpoint. z grows away from the reader.
    const project = (p, depth) => {
      if (!d3) return p;
      let [x, y] = p, z = depth;
      const cx = w / 2, cy = h / 2;
      if (d3.rotY) { const g = d3.rotY * Math.PI / 180, dx = x - cx; x = cx + dx * Math.cos(g) + z * Math.sin(g); z = -dx * Math.sin(g) + z * Math.cos(g); }
      if (d3.rotX) { const g = d3.rotX * Math.PI / 180, dy = y - cy; y = cy + dy * Math.cos(g) + z * Math.sin(g); z = -dy * Math.sin(g) + z * Math.cos(g); }
      if (d3.parallel) { const g = d3.skewAngle * Math.PI / 180, k = d3.skewAmount; return [x + z * k * Math.cos(g), y + z * k * Math.sin(g)]; }
      const vx = cx + d3.originX * w + d3.viewX, vy = cy + d3.originY * h + d3.viewY, s = d3.viewZ / Math.max(1, d3.viewZ + z);
      return [vx + (x - vx) * s, vy + (y - vy) * s];
    };
    const curved = (wa.preset >= 148 && wa.preset <= 151);
    const straight = (wa.preset === 136 || wa.preset === 172 || wa.preset === 173) && !(d3 && !d3.parallel);
    const cols = straight ? 1 : curved ? 96 : 48, rows = curved ? 4 : (wa.preset === 170 || wa.preset === 171 || (d3 && !d3.parallel)) ? 10 : 1;
    const clips = [], cells = [];
    const ov = 0.35;   // neighbouring windows overlap a hair so no seams show
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      // room around the outer edge for the outline
      const x0 = c === 0 ? -w * 0.1 : w * c / cols - ov, x1 = c === cols - 1 ? w * 1.1 : w * (c + 1) / cols + ov;
      const y0 = r === 0 ? -h * 0.2 : h * r / rows - ov, y1 = r === rows - 1 ? h * 1.2 : h * (r + 1) / rows + ov;
      if (cols > 1 || rows > 1) clips.push(`<clipPath id="${id}c${c}_${r}"><rect x="${x0.toFixed(2)}" y="${y0.toFixed(2)}" width="${(x1 - x0).toFixed(2)}" height="${(y1 - y0).toFixed(2)}"/></clipPath>`);
      cells.push([(c + 0.5) / cols, (r + 0.5) / rows, 0.5 / cols, 0.5 / rows, `${c}_${r}`]);
    }
    const warped = (ref, depth) => cells.map(([u, v, du, dv, key]) => {
      const G = (a, b) => project(F0(a, b), depth);
      const l = G(u - du, v), rr = G(u + du, v), t = G(u, v - dv), b = G(u, v + dv), m = G(u, v);
      const ax = (rr[0] - l[0]) / (2 * du * w), ay = (rr[1] - l[1]) / (2 * du * w), bx = (b[0] - t[0]) / (2 * dv * h), by = (b[1] - t[1]) / (2 * dv * h);
      const e = m[0] - ax * u * w - bx * v * h, f = m[1] - ay * u * w - by * v * h;
      const use = `<use href="#${ref}"/>`;
      return `<g transform="matrix(${[ax, ay, bx, by].map(n => n.toFixed(5)).join(' ')} ${e.toFixed(3)} ${f.toFixed(3)})">${cols > 1 || rows > 1 ? `<g clip-path="url(#${id}c${key})">${use}</g>` : use}</g>`;
    }).join('');

    const light = d3 ? d3.light : 1;
    const fill = o.fill || (o.fillGradient ? '#000000' : 'none');
    const sw = o.stroke ? (o.strokeWidth || 0) : 0;
    let defs = clips.join(''), paint = shade(fill, light);
    const g = o.fillGradient;
    if (g && g.stops && g.stops.length > 1) {
      const st = g.stops.map(([p, c, a]) => `<stop offset="${p}" stop-color="${shade(c, light)}" stop-opacity="${a == null ? 1 : a}"/>`).join('');
      const ang = (g.angle == null ? 90 : g.angle) * Math.PI / 180, dx = Math.cos(ang), dy = Math.sin(ang), k = (Math.abs(dx) * w + Math.abs(dy) * h) / 2;
      const inv = (q) => ` gradientTransform="matrix(${1 / q[0]} 0 0 ${1 / q[1]} ${-q[2] / q[0]} ${-q[3] / q[1]})"`;
      mats.forEach((q, i) => { if (q) defs += g.type === 'radial' ? `<radialGradient id="${id}g${i}"${inv(q)} gradientUnits="userSpaceOnUse" cx="${w / 2}" cy="${h / 2}" r="${Math.hypot(w, h) / 2}">${st}</radialGradient>`
        : `<linearGradient id="${id}g${i}"${inv(q)} gradientUnits="userSpaceOnUse" x1="${w / 2 - dx * k}" y1="${h / 2 - dy * k}" x2="${w / 2 + dx * k}" y2="${h / 2 + dy * k}">${st}</linearGradient>`; });
      paint = null;
    }
    defs += `<g id="${id}f" fill="${paint || fill}" stroke="${sw && !d3 ? o.stroke : 'none'}" stroke-linejoin="round">${flatFor(sw, paint ? null : id + 'g')}</g>`;
    let out = '';
    if (wa.shadow && !d3) {
      const s = wa.shadow, rot = -(o.rotation || 0) * Math.PI / 180, dx = s.dx * Math.cos(rot) - s.dy * Math.sin(rot), dy = s.dx * Math.sin(rot) + s.dy * Math.cos(rot);
      defs += `<g id="${id}s" fill="${s.color}" stroke="${sw ? s.color : 'none'}" stroke-linejoin="round">${flatFor(sw)}</g>`;
      out += `<g transform="translate(${dx.toFixed(2)} ${dy.toFixed(2)})" opacity="${s.opacity}">${warped(id + 's', 0)}</g>`;
    }
    if (d3) {
      const side = shade(d3.color || fill, Math.max(0.06, d3.sideLight * 0.4)), a = project(F0(0.5, 0.5), 0), b = project(F0(0.02, 0.5), d3.depth), c = project(F0(0.02, 0.5), 0), b2 = project(F0(0.98, 0.5), d3.depth), c2 = project(F0(0.98, 0.5), 0);
      const far = Math.max(Math.hypot(b[0] - c[0], b[1] - c[1]), Math.hypot(b2[0] - c2[0], b2[1] - c2[1])), n = Math.max(2, Math.min(straight ? 40 : 14, Math.ceil(far / 1.5)));
      defs += `<g id="${id}d" fill="${side}" stroke="${side}" stroke-linejoin="round">${flatFor(Math.min(3, far / n))}</g>`;
      for (let k = n; k >= 1; k--) out += warped(id + 'd', d3.depth * k / n);
    }
    out += warped(id + 'f', 0);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="overflow:visible;display:block;position:absolute;inset:0"><defs>${defs}</defs>${out}</svg>`;
  };
})();
