'use strict';
/* ---- Mini-PDF (WinAnsi + TrueType Poppins embarquée) ---- */
globalThis.PDFLib = (() => {
  const SPECIAL = {0x20AC:128,0x201A:130,0x0192:131,0x201E:132,0x2026:133,0x2020:134,0x2021:135,0x02C6:136,0x2030:137,0x0160:138,0x2039:139,0x0152:140,0x017D:142,0x2018:145,0x2019:146,0x201C:147,0x201D:148,0x2022:149,0x2013:150,0x2014:151,0x02DC:152,0x2122:153,0x0161:154,0x203A:155,0x0153:156,0x017E:158,0x0178:159,0x202F:160,0x2009:32,0x2212:45};
  const RTL = /^[^\p{L}]*[\u0590-\u08FF]/u; // sens donné par la première lettre
  const connu = s => [...String(s)].every(ch => { const u = ch.codePointAt(0); return SPECIAL[u] !== undefined || (u >= 32 && u < 256 && !(u >= 127 && u < 160)); });
  const enc = s => { let o = []; for (const ch of String(s)) { const u = ch.codePointAt(0);
    o.push(SPECIAL[u] !== undefined ? SPECIAL[u] : (u >= 32 && u < 256 && !(u >= 127 && u < 160)) ? u : 63); } return o; };
  const esc = codes => codes.map(c => c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c)
    : c < 32 || c > 126 ? '\\' + c.toString(8).padStart(3, '0') : String.fromCharCode(c)).join('');
  const f2 = n => (Math.round(n * 100) / 100).toString();
  const hex = h => [1, 3, 5].map(i => f2(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
  const MM = 72 / 25.4, W = 595.28, H = 841.89;

  class Doc {
    constructor(fonts) { this.fonts = fonts; this.pages = []; this.images = {}; }
    addPage() { this.cur = []; this.pages.push(this.cur); }
    width(s, f, size) { if (!connu(s)) return this.rasterWidth(s, f, size); const w = this.fonts[f].w; return enc(s).reduce((a, c) => a + (w[c - 32] || 500), 0) * size / 1000; }
    // coordonnées en mm, origine en haut à gauche ; y = ligne de base
    text(x, y, s, o = {}) {
      if (!connu(s)) return this.raster(x, y, s, o);
      const f = o.font || 'R', size = o.size || 9; let px = x * MM;
      const tw = this.width(s, f, size);
      if (o.align === 'right') px -= tw; else if (o.align === 'center') px -= tw / 2;
      this.cur.push(`BT /F${f} ${f2(size)} Tf ${hex(o.color || '#15110E')} rg ${f2(px)} ${f2(H - y * MM)} Td (${esc(enc(s))}) Tj ET`);
    }
    rotText(x, y, s, deg, o) {
      const a = deg * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), f = o.font || 'B', size = o.size;
      const tw = this.width(s, f, size), px = x * MM - c * tw / 2, py = H - y * MM - sn * tw / 2;
      this.cur.push(`q /GS1 gs BT /F${f} ${f2(size)} Tf ${hex(o.color)} rg ${f2(c)} ${f2(sn)} ${f2(-sn)} ${f2(c)} ${f2(px)} ${f2(py)} Tm (${esc(enc(s))}) Tj ET Q`);
    }
    rect(x, y, w, h, fill, stroke, lw = 0.5) {
      const r = `${f2(x * MM)} ${f2(H - (y + h) * MM)} ${f2(w * MM)} ${f2(h * MM)} re`;
      if (fill && stroke) this.cur.push(`${hex(fill)} rg ${hex(stroke)} RG ${lw} w ${r} B`);
      else if (fill) this.cur.push(`${hex(fill)} rg ${r} f`);
      else this.cur.push(`${hex(stroke)} RG ${lw} w ${r} S`);
    }
    line(x1, y1, x2, y2, color, lw = 0.4) {
      this.cur.push(`${hex(color)} RG ${lw} w ${f2(x1 * MM)} ${f2(H - y1 * MM)} m ${f2(x2 * MM)} ${f2(H - y2 * MM)} l S`);
    }
    image(name, b64jpeg, pw, ph, x, y, w, h) {
      if (!this.images[name]) this.images[name] = { bin: atob(b64jpeg), pw, ph };
      this.cur.push(`q ${f2(w * MM)} 0 0 ${f2(h * MM)} ${f2(x * MM)} ${f2(H - (y + h) * MM)} cm /Im${name} Do Q`);
    }
    // Un texte hors Windows-1252 (arabe, cyrillique, polonais...) est dessiné par le navigateur puis intégré en image.
    raster(x, y, s, o = {}) {
      const size = o.size || 9, k = 4, bg = o.bg || '#FFFFFF', rtl = RTL.test(s);
      const police = `${o.font === 'B' ? 700 : 400} ${size * k}px Poppins, system-ui, sans-serif`;
      const key = [s, size, o.font, o.color, bg].join('|'); this._r = this._r || {};
      let im = this._r[key];
      if (!im) {
        const cv = document.createElement('canvas'), c = cv.getContext('2d'); c.font = police;
        const w = Math.ceil(c.measureText(s).width + 2 * k), h = Math.ceil(size * 1.75 * k);
        cv.width = w; cv.height = h; c.fillStyle = bg; c.fillRect(0, 0, w, h);
        c.font = police; c.fillStyle = o.color || '#15110E'; c.direction = rtl ? 'rtl' : 'ltr'; c.textAlign = rtl ? 'right' : 'left';
        c.fillText(s, rtl ? w - k : k, Math.round(size * 1.25 * k));
        im = this._r[key] = { name: 'T' + Object.keys(this._r).length, b64: cv.toDataURL('image/jpeg', 0.92).split(',')[1], w, h };
      }
      const wmm = im.w / k / MM, hmm = im.h / k / MM;
      const left = o.align === 'right' ? x - wmm : o.align === 'center' ? x - wmm / 2 : x;
      this.image(im.name, im.b64, im.w, im.h, left, y - size * 1.25 / MM, wmm, hmm);
    }
    rasterWidth(s, f, size) { const c = (this._mc = this._mc || document.createElement('canvas').getContext('2d'));
      c.font = `${f === 'B' ? 700 : 400} ${size * 4}px Poppins, system-ui, sans-serif`; return c.measureText(s).width / 4; }
    couper(m, f, size, maxW) { const out = []; let l = '';
      for (const ch of m) { if (l && this.width(l + ch, f, size) > maxW * MM) { out.push(l); l = ch; } else l += ch; } out.push(l); return out; }
    wrap(s, f, size, maxW) {
      const out = []; for (const para of String(s).split('\n')) {
        let line = ''; for (const word of para.split(/\s+/).filter(Boolean).flatMap(m => this.couper(m, f, size, maxW))) {
          const t = line ? line + ' ' + word : word;
          if (this.width(t, f, size) <= maxW * MM || !line) line = t; else { out.push(line); line = word; }
        } out.push(line);
      } return out;
    }
    build() {
      const objs = []; const add = s => { objs.push(s); return objs.length; };
      const cat = add(''), pagesId = add('');
      const fontIds = {};
      for (const k of Object.keys(this.fonts)) {
        const F = this.fonts[k], bin = atob(F.b64);
        const ff = add(`<< /Length ${bin.length} /Length1 ${bin.length} >>\nstream\n${bin}\nendstream`);
        const fd = add(`<< /Type /FontDescriptor /FontName /${F.name} /Flags 32 /FontBBox [${F.bbox.join(' ')}] /ItalicAngle 0 /Ascent ${F.asc} /Descent ${F.desc} /CapHeight ${F.cap} /StemV 80 /FontFile2 ${ff} 0 R >>`);
        fontIds[k] = add(`<< /Type /Font /Subtype /TrueType /BaseFont /${F.name} /FirstChar 32 /LastChar 255 /Widths [${F.w.join(' ')}] /Encoding /WinAnsiEncoding /FontDescriptor ${fd} 0 R >>`);
      }
      const imgIds = {};
      for (const [n, im] of Object.entries(this.images))
        imgIds[n] = add(`<< /Type /XObject /Subtype /Image /Width ${im.pw} /Height ${im.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bin.length} >>\nstream\n${im.bin}\nendstream`);
      const gs = add('<< /Type /ExtGState /ca 0.10 >>');
      const res = `<< /Font << ${Object.entries(fontIds).map(([k, i]) => `/F${k} ${i} 0 R`).join(' ')} >> /XObject << ${Object.entries(imgIds).map(([k, i]) => `/Im${k} ${i} 0 R`).join(' ')} >> /ExtGState << /GS1 ${gs} 0 R >> >>`;
      const kids = this.pages.map(p => { const c = p.join('\n');
        const cid = add(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
        return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources ${res} /Contents ${cid} 0 R >>`); });
      objs[cat - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
      objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
      let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const offs = [];
      objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const x = out.length;
      out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
      out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
      const u = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) u[i] = out.charCodeAt(i) & 255; return u;
    }
  }
  return { Doc };
})();
