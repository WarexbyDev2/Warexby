'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const DPR = () => Math.min(devicePixelRatio || 1, 2);

/* Dibuja un cuadro por refresco, solo mientras el elemento estÃ¡ en pantalla
   y hasta que la funciÃ³n devuelva false. Devuelve cÃ³mo despertarlo. */
function bucle(el, cuadro) {
  let id = 0, visible = false;
  const paso = t => { id = 0; if (cuadro(t) !== false) pedir(); };
  const pedir = () => { if (!id && visible) id = requestAnimationFrame(paso); };
  new IntersectionObserver(entradas => {
    visible = entradas.at(-1).isIntersecting;
    if (visible) pedir(); else { cancelAnimationFrame(id); id = 0; }
  }).observe(el);
  return pedir;
}

/* ---------- Entradas al desplazarse (primero, para que nada quede oculto) ---------- */
{
  const io = new IntersectionObserver(entradas => {
    entradas.filter(e => e.isIntersecting).forEach((e, i) => {
      e.target.style.setProperty('--d', i);
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  $$('[data-reveal]').forEach(el => io.observe(el));
}

/* ---------- Estado compartido: 8 bytes ---------- */
const glifo = n => (n < 32 || (n > 126 && n < 161) || n === 173) ? 'â–¡' : String.fromCharCode(n);

class Memoria extends EventTarget {
  #bytes = new Uint8Array(8);
  constructor(texto) { super(); this.escribir(texto); }
  escribir(texto) {
    this.#bytes.fill(0);
    [...texto].slice(0, 7).forEach((c, i) => {
      const n = c.codePointAt(0);
      this.#bytes[i] = n < 256 ? n : 63;
    });
    this.dispatchEvent(new Event('cambio'));
  }
  alternar(i, b) { this.#bytes[i] ^= 1 << b; this.dispatchEvent(new Event('cambio')); }
  bit(i, b) { return (this.#bytes[i] >> b) & 1; }
  byte(i) { return this.#bytes[i]; }
  /* Igual que en C: la cadena termina en el primer cero. */
  get largo() { const n = this.#bytes.indexOf(0); return n < 0 ? 8 : n; }
  get cadena() { return Array.from(this.#bytes.subarray(0, this.largo), glifo).join(''); }
  get hex() {
    const v = new DataView(this.#bytes.buffer).getBigUint64(0, true);
    return '0x' + v.toString(16).padStart(16, '0').toUpperCase();
  }
}
const memoria = new Memoria('Warexby');

/* ---------- Plano de 64 anillos ---------- */
{
  const plano = $('#bits'), estado = $('#estado'), restaurar = $('#restaurar'), campo = $('#texto');
  const inicial = estado.textContent;
  const columnas = Array.from({ length: 8 }, (_, i) => {
    const col = document.createElement('div');
    col.className = 'byte';
    const letra = document.createElement('span');
    letra.className = 'byte__char';
    col.append(letra);
    const bits = [];
    for (let b = 7; b >= 0; b--) {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'bit';
      boton.setAttribute('aria-label', `Byte ${i + 1}, bit ${b}`);
      boton.addEventListener('click', () => { memoria.alternar(i, b); explicar(i, b); });
      bits[b] = boton;
      col.append(boton);
    }
    plano.append(col);
    return { letra, bits };
  });

  function explicar(i, b) {
    const n = memoria.byte(i);
    let extra = `Como entero de 64 bits: ${memoria.hex}`;
    if (memoria.largo === 8) extra = 'Falta el cero final: en C, printf seguirÃ­a leyendo memoria ajena.';
    else if (n === 0 && i < 7) extra = 'Un cero corta la cadena: en C, lo que sigue deja de verse.';
    else if (b === 5 && /[a-z]/i.test(glifo(n))) extra = 'El bit 5 es el que separa mayÃºsculas de minÃºsculas.';
    estado.textContent = `Ahora el byte ${i + 1} vale ${n}. ${extra}`;
  }
  function pintar() {
    columnas.forEach(({ letra, bits }, i) => {
      const n = memoria.byte(i);
      letra.textContent = n === 0 ? '\\0' : n === 32 ? 'â£' : glifo(n);
      bits.forEach((el, b) => el.setAttribute('aria-pressed', memoria.bit(i, b) === 1));
    });
    restaurar.hidden = memoria.hex === '0x0079627865726157';
  }
  memoria.addEventListener('cambio', pintar);
  campo.addEventListener('input', () => {
    memoria.escribir(campo.value || 'Warexby');
    estado.textContent = campo.value ? `Â«${memoria.cadena}Â» como entero de 64 bits: ${memoria.hex}` : inicial;
  });
  $('#otro-nombre').addEventListener('submit', e => { e.preventDefault(); campo.blur(); });
  restaurar.addEventListener('click', () => {
    campo.value = '';
    memoria.escribir('Warexby');
    estado.textContent = inicial;
    campo.focus({ preventScroll: true });
  });
  pintar();
}

/* ---------- El nombre, hecho de pÃ­xeles con masa ---------- */
{
  const lienzo = $('#nombre'), ctx = lienzo.getContext('2d');
  const aux = document.createElement('canvas'), actx = aux.getContext('2d', { willReadFrequently: true });
  let W = 0, H = 0, paso = 5, n = 0, primera = true;
  let x = new Float32Array(0), y = x, vx = x, vy = x, tx = x, ty = x;
  const raton = { x: -1e4, y: -1e4, fuerza: 0 };

  /* Dibuja el texto fuera de pantalla y devuelve los pÃ­xeles con tinta. */
  function muestrear() {
    const texto = memoria.cadena;
    if (!texto.trim()) return [];
    const filas = W < 700 && texto.length > 4 ? [texto.slice(0, 4), texto.slice(4)] : [texto];
    const fuente = t => `700 ${t}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    aux.width = W; aux.height = H;
    actx.font = fuente(100);
    const med = filas.map(f => actx.measureText(f)), sep = 8;
    const ancho = Math.max(1, ...med.map(m => m.actualBoundingBoxLeft + m.actualBoundingBoxRight));
    const alto = Math.max(1, med.reduce((s, m) => s + m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, (filas.length - 1) * sep));
    const k = Math.min(W / ancho, H / alto);
    actx.font = fuente(100 * k);
    let base = 0;
    filas.forEach((f, i) => {
      base += med[i].actualBoundingBoxAscent * k;
      actx.fillText(f, med[i].actualBoundingBoxLeft * k, base);
      base += (med[i].actualBoundingBoxDescent + sep) * k;
    });
    const datos = actx.getImageData(0, 0, W, H).data, puntos = [];
    for (let py = paso / 2; py < H; py += paso)
      for (let px = paso / 2; px < W; px += paso)
        if (datos[((py | 0) * W + (px | 0)) * 4 + 3] > 110) puntos.push([px, py]);
    return puntos;
  }

  function apuntar() {
    const p = muestrear(), m = p.length, viejo = n;
    /* Reparto al azar, para que las letras se rearmen desde todo el nombre. */
    for (let i = m - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [p[i], p[j]] = [p[j], p[i]]; }
    const crecer = a => { const r = new Float32Array(m); r.set(a.subarray(0, Math.min(viejo, m))); return r; };
    x = crecer(x); y = crecer(y); vx = crecer(vx); vy = crecer(vy);
    tx = new Float32Array(m); ty = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      [tx[i], ty[i]] = p[i];
      if (i < viejo) continue;
      if (primera || !viejo) { x[i] = Math.random() * W; y[i] = H * (0.5 + Math.random()); }
      else { const k = Math.random() * Math.min(viejo, m) | 0; x[i] = x[k]; y[i] = y[k]; }
    }
    n = m;
    if (m) primera = false;
    if (quieto.matches) { x.set(tx); y.set(ty); vx.fill(0); vy.fill(0); }
    lienzo.setAttribute('aria-label', memoria.cadena || 'Cadena vacÃ­a');
    pedir();
  }

  function cuadro() {
    const R = Math.max(70, W * 0.085), R2 = R * R;
    let energia = 0;
    for (let i = 0; i < n; i++) {
      let ax = (tx[i] - x[i]) * 0.055, ay = (ty[i] - y[i]) * 0.055;
      const dx = x[i] - raton.x, dy = y[i] - raton.y, d2 = dx * dx + dy * dy;
      if (raton.fuerza > 0.02 && d2 < R2) {
        const d = Math.sqrt(d2) || 1, f = (1 - d / R) * 5.5 * raton.fuerza;
        ax += dx / d * f; ay += dy / d * f;
      }
      vx[i] = (vx[i] + ax) * 0.8; vy[i] = (vy[i] + ay) * 0.8;
      x[i] += vx[i]; y[i] += vy[i];
      energia += Math.abs(vx[i]) + Math.abs(vy[i]);
    }
    raton.fuerza *= 0.95;
    const dpr = DPR(), lado = paso * 0.84;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#cdd6f4';
    for (let i = 0; i < n; i++) ctx.fillRect(x[i] - lado / 2, y[i] - lado / 2, lado, lado);
    return raton.fuerza > 0.02 || energia > n * 0.004;
  }
  const pedir = bucle(lienzo, cuadro);

  function medir() {
    const w = lienzo.clientWidth, h = lienzo.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; paso = Math.max(3, W / 270);
    lienzo.width = W * DPR(); lienzo.height = H * DPR();
    apuntar();
  }
  const mover = e => {
    const c = lienzo.getBoundingClientRect();
    if (quieto.matches || e.clientY > c.bottom + 100) return;
    raton.x = e.clientX - c.left; raton.y = e.clientY - c.top; raton.fuerza = 1;
    pedir();
  };
  $('.hero').addEventListener('pointermove', mover, { passive: true });
  $('.hero').addEventListener('pointerdown', mover, { passive: true });
  document.fonts.load('700 100px "Barlow Condensed"').catch(() => {}).then(() => {
    memoria.addEventListener('cambio', apuntar);
    new ResizeObserver(medir).observe(lienzo);
  });
}

/* ---------- Rasterizador por software ---------- */
{
  const lienzo = $('#raster'), ctx = lienzo.getContext('2d'), medidas = $('#medidas');
  const U = 14, V = 8, N = 64, PASO = 2.15;
  let W = 0, H = 0, imagen, color, z, modo = 'solido';
  let giro = -0.5, cabeceo = 0.95, vGiro = 0, arrastre = null, antes = 0, suma = 0, cuenta = 0;
  const angulo = new Float32Array(N), P = new Float32Array(N * U * V * 3);
  const A = new Float32Array(3), B = new Float32Array(3);
  const abgr = (r, g, b) => (255 << 24 | b << 16 | g << 8 | r) >>> 0;
  const rampa = (r, g, b) => Uint32Array.from({ length: 7 }, (_, i) => { const k = 0.14 + i * 0.86 / 6; return abgr(r * k, g * k, b * k); });
  const VERDE = rampa(203, 166, 247), HUESO = rampa(166, 173, 200), COBRE = abgr(243, 139, 168), FONDO = abgr(17, 17, 27);
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);

  /* TriÃ¡ngulos de un toro de UÃ—V vÃ©rtices */
  const caras = [];
  for (let u = 0; u < U; u++) for (let v = 0; v < V; v++) {
    const a = u * V + v, b = ((u + 1) % U) * V + v, c = ((u + 1) % U) * V + (v + 1) % V, d = u * V + (v + 1) % V;
    caras.push(a, b, c, a, c, d);
  }
  const tabla = (f, n) => Float32Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2));
  const su = tabla(Math.sin, U), cu = tabla(Math.cos, U), sv = tabla(Math.sin, V), cv = tabla(Math.cos, V);

  function linea(x0, y0, z0, x1, y1, z1, c) {
    const pasos = Math.min(2000, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))) || 1;
    for (let i = 0; i <= pasos; i++) {
      const t = i / pasos, px = Math.floor(x0 + (x1 - x0) * t), py = Math.floor(y0 + (y1 - y0) * t);
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      const k = py * W + px, w = z0 + (z1 - z0) * t;
      if (w > z[k]) { z[k] = w; color[k] = c; }
    }
  }

  function cuadro(t) {
    if (!W) return false;
    const dt = Math.min(50, t - antes || 16), inicio = performance.now();
    antes = t;
    if (!arrastre) { vGiro *= 0.95; giro += vGiro + (quieto.matches ? 0 : dt * 0.00022); }
    color.fill(FONDO); z.fill(0);

    const cg = Math.cos(giro), sg = Math.sin(giro), cc = Math.cos(cabeceo), sc = Math.sin(cabeceo);
    const foco = Math.min(W * 0.95, H * 1.35), dist = 25;
    const proyectar = (px, py, pz, o, s) => {
      const x1 = px * cg - py * sg, y1 = px * sg + py * cg;
      const y2 = y1 * cc + pz * sc, z2 = pz * cc - y1 * sc;
      const w = 1 / (dist - z2);
      o[s] = W / 2 + x1 * foco * w; o[s + 1] = H * 0.48 - y2 * foco * w; o[s + 2] = w;
    };

    let moviendo = false, dibujados = 0;
    for (let i = 0; i < N; i++) {
      const columna = i % 8, fila = i >> 3, uno = memoria.bit(columna, 7 - fila);
      const falta = (uno ? Math.PI / 4 : -Math.PI / 4) - angulo[i];
      if (Math.abs(falta) > 0.002) { angulo[i] += quieto.matches ? falta : falta * 0.1; moviendo = true; }
      const ox = (columna - 3.5) * PASO, oy = (3.5 - fila) * PASO, base = i * U * V * 3;
      const dx = Math.cos(angulo[i]), dy = Math.sin(angulo[i]);
      for (let u = 0; u < U; u++) for (let v = 0; v < V; v++) {
        const r = 0.86 + 0.24 * cv[v], l = 0.36 * sv[v];
        proyectar(ox + dx * r * cu[u] - dy * l, oy + dy * r * cu[u] + dx * l, r * su[u], P, base + (u * V + v) * 3);
      }
      const tono = uno ? VERDE : HUESO;
      for (let f = 0; f < caras.length; f += 3) {
        const a = base + caras[f] * 3, b = base + caras[f + 1] * 3, c = base + caras[f + 2] * 3;
        const x0 = P[a], y0 = P[a + 1], w0 = P[a + 2], x1 = P[b], y1 = P[b + 1], w1 = P[b + 2], x2 = P[c], y2 = P[c + 1], w2 = P[c + 2];
        const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (area >= 0) continue; /* de espaldas a la cÃ¡mara */
        dibujados++;
        if (modo === 'malla') { const k = tono[5]; linea(x0, y0, w0, x1, y1, w1, k); linea(x1, y1, w1, x2, y2, w2, k); continue; }

        /* Luz por cara: normal en espacio de cÃ¡mara, deshaciendo la perspectiva */
        const X0 = (x0 - W / 2) / w0, Y0 = (H * 0.48 - y0) / w0, Z0 = -foco / w0;
        const e1x = (x1 - W / 2) / w1 - X0, e1y = (H * 0.48 - y1) / w1 - Y0, e1z = -foco / w1 - Z0;
        const e2x = (x2 - W / 2) / w2 - X0, e2y = (H * 0.48 - y2) / w2 - Y0, e2z = -foco / w2 - Z0;
        const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        const luz = Math.max(0, (nx * -0.45 + ny * 0.62 + nz * 0.64) / (Math.hypot(nx, ny, nz) || 1));
        const nivel = 0.5 + luz * 5.4;

        const minX = Math.max(0, Math.ceil(Math.min(x0, x1, x2))), maxX = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2)));
        const minY = Math.max(0, Math.ceil(Math.min(y0, y1, y2))), maxY = Math.min(H - 1, Math.floor(Math.max(y0, y1, y2)));
        const inv = 1 / area;
        for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
          const l0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) * inv;
          const l1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) * inv;
          const l2 = 1 - l0 - l1;
          if (l0 < 0 || l1 < 0 || l2 < 0) continue;
          const w = l0 * w0 + l1 * w1 + l2 * w2, k = py * W + px;
          if (w <= z[k]) continue;
          z[k] = w;
          if (modo === 'profundidad') {
            const g = Math.max(45, Math.min(255, (w - 0.027) / 0.037 * 210 + 45));
            color[k] = abgr(g, g, g);
          } else color[k] = tono[Math.min(6, nivel + BAYER[(py & 3) << 2 | px & 3] | 0)];
        }
      }
    }
    if (modo !== 'profundidad') {
      const L = 4.6 * PASO;
      for (let i = 0; i < 8; i++) {
        const p = (i - 3.5) * PASO;
        proyectar(-L, p, 0, A, 0); proyectar(L, p, 0, B, 0); linea(...A, ...B, COBRE);
        proyectar(p, -L, 0, A, 0); proyectar(p, L, 0, B, 0); linea(...A, ...B, COBRE);
      }
    }
    ctx.putImageData(imagen, 0, 0);

    suma += performance.now() - inicio;
    if (++cuenta === 45) {
      medidas.textContent = `${dibujados.toLocaleString('es', { useGrouping: 'always' })} triÃ¡ngulos a la vista, ${(suma / cuenta).toFixed(1).replace('.', ',')} ms por cuadro, sin GPU`;
      suma = cuenta = 0;
    }
    return !quieto.matches || moviendo || !!arrastre || Math.abs(vGiro) > 1e-4;
  }
  const pedir = bucle(lienzo, cuadro);

  /* La malla usa todos los pÃ­xeles; los modos con relleno, pÃ­xeles grandes. */
  function medir() {
    const escala = modo === 'malla' ? 1 : lienzo.clientWidth < 700 ? 2 : 3;
    const w = Math.round(lienzo.clientWidth / escala), h = Math.round(lienzo.clientHeight / escala);
    if (!w || !h || (w === W && h === H)) return;
    W = lienzo.width = w; H = lienzo.height = h;
    imagen = ctx.createImageData(W, H);
    color = new Uint32Array(imagen.data.buffer);
    z = new Float32Array(W * H);
    pedir();
  }
  new ResizeObserver(medir).observe(lienzo);

  lienzo.addEventListener('pointerdown', e => { arrastre = { x: e.clientX, y: e.clientY }; lienzo.setPointerCapture(e.pointerId); pedir(); });
  lienzo.addEventListener('pointermove', e => {
    if (!arrastre) return;
    vGiro = (e.clientX - arrastre.x) * 0.006;
    giro += vGiro;
    cabeceo = Math.max(0, Math.min(1.35, cabeceo - (e.clientY - arrastre.y) * 0.006));
    arrastre = { x: e.clientX, y: e.clientY };
  });
  for (const tipo of ['pointerup', 'pointercancel']) lienzo.addEventListener(tipo, () => { arrastre = null; });
  memoria.addEventListener('cambio', () => pedir());
  $('#modos').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    modo = b.dataset.modo;
    $$('#modos button').forEach(o => o.setAttribute('aria-pressed', o === b));
    medir();
    pedir();
  });
}

/* ---------- JS y C++, lÃ­nea a lÃ­nea ---------- */
{
  const textos = {
    estado: 'El valor es privado: nadie lo cambia sin pasar por la clase.',
    guarda: 'Si el valor no cambiÃ³, no hay aviso. AsÃ­ se evitan ciclos y trabajo de mÃ¡s.',
    aviso: 'El objeto anuncia el cambio sin saber quiÃ©n escucha: un evento en la web, una seÃ±al en Qt.',
    escucha: 'La interfaz se conecta desde afuera. La clase no conoce la pantalla.'
  };
  const elegir = c => {
    $$('#conceptos button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === c));
    $$('.twin pre span').forEach(s => s.classList.toggle('is-on', s.dataset.c === c));
    $('#explicacion').textContent = textos[c];
  };
  $('#conceptos').addEventListener('click', e => { const b = e.target.closest('button'); if (b) elegir(b.dataset.c); });
  $$('.twin pre span').forEach(s => s.addEventListener('pointerenter', () => elegir(s.dataset.c)));
  elegir('estado');
}

/* ---------- Asignador first-fit ---------- */
{
  const CELDAS = 256, TAM = 16, COLORES = ['#cba6f7', '#f38ba8', '#a6e3a1', '#89b4fa'];
  const lienzo = $('#heap'), ctx = lienzo.getContext('2d'), salida = $('#heap-estado');
  let W = 0, H = 0, cols = 32, bloques = [], serie = 0;
  const tinta = new Array(CELDAS).fill(null), nace = new Float64Array(CELDAS), muere = new Float64Array(CELDAS);

  const dir = b => '0x' + (0x1000 + (b.ini + 1) * TAM).toString(16);
  function huecos() {
    const r = [];
    let i = 0;
    for (const b of bloques) { if (b.ini > i) r.push({ ini: i, n: b.ini - i }); i = b.ini + b.n; }
    if (i < CELDAS) r.push({ ini: i, n: CELDAS - i });
    return r;
  }
  function informe(texto) {
    const h = huecos(), libre = h.reduce((s, o) => s + o.n, 0) * TAM, mayor = Math.max(0, ...h.map(o => o.n)) * TAM;
    salida.textContent = `${texto} Quedan ${libre} bytes libres; el hueco mÃ¡s grande es de ${mayor}.`;
  }
  function malloc(bytes) {
    const n = Math.ceil(bytes / TAM) + 1, h = huecos(), hueco = h.find(o => o.n >= n);
    if (!hueco) {
      const alcanza = h.reduce((s, o) => s + o.n, 0) >= n;
      return informe(`malloc(${bytes}) devuelve NULL: ${alcanza ? 'hay memoria, pero repartida en huecos chicos.' : 'no alcanza la memoria.'}`);
    }
    const bloque = { ini: hueco.ini, n }, c = COLORES[serie++ % COLORES.length], ahora = performance.now();
    bloques.push(bloque);
    bloques.sort((a, b) => a.ini - b.ini);
    for (let i = 0; i < n; i++) {
      tinta[bloque.ini + i] = c;
      nace[bloque.ini + i] = quieto.matches ? -1e9 : ahora + i * 9;
      muere[bloque.ini + i] = Infinity;
    }
    informe(`malloc(${bytes}) devuelve ${dir(bloque)}.`);
    pedir();
  }
  function free(b) {
    if (!b) return informe('No hay nada para liberar.');
    bloques = bloques.filter(o => o !== b);
    const ahora = performance.now();
    for (let i = 0; i < b.n; i++) muere[b.ini + i] = quieto.matches ? -1e9 : ahora + i * 5;
    informe(`free(${dir(b)}).`);
    pedir();
  }

  const suave = t => 1 - (1 - Math.max(0, Math.min(1, t))) ** 4;
  function cuadro() {
    const t = performance.now(), dpr = DPR(), lado = W / cols, s = lado * 0.88;
    const cabeceras = new Set(bloques.map(b => b.ini));
    let vivo = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < CELDAS; i++) {
      const cx = (i % cols + 0.5) * lado, cy = ((i / cols | 0) + 0.5) * lado;
      ctx.fillStyle = '#313244';
      ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
      if (!tinta[i]) continue;
      const entra = suave((t - nace[i]) / 380), sale = muere[i] === Infinity ? 0 : suave((t - muere[i]) / 320);
      const k = s * entra * (1 - sale);
      if (entra < 1 || (muere[i] !== Infinity && sale < 1)) vivo = true;
      ctx.fillStyle = tinta[i];
      ctx.fillRect(cx - k / 2, cy - k / 2, k, k);
      if (cabeceras.has(i)) {
        ctx.fillStyle = '#f9e2af';
        ctx.beginPath(); ctx.arc(cx, cy, k * 0.24, 0, 7); ctx.fill();
      }
    }
    return vivo;
  }
  const pedir = bucle(lienzo, cuadro);

  new ResizeObserver(() => {
    W = lienzo.clientWidth; H = lienzo.clientHeight;
    cols = W > H * 2 ? 32 : 16;
    lienzo.width = W * DPR(); lienzo.height = H * DPR();
    pedir();
  }).observe(lienzo);

  lienzo.addEventListener('click', e => {
    const c = lienzo.getBoundingClientRect(), lado = c.width / cols;
    const i = ((e.clientY - c.top) / lado | 0) * cols + ((e.clientX - c.left) / lado | 0);
    const b = bloques.find(o => i >= o.ini && i < o.ini + o.n);
    if (b) free(b);
  });
  $$('[data-malloc]').forEach(b => b.addEventListener('click', () => malloc(+b.dataset.malloc)));
  $('#free').addEventListener('click', () => free(bloques[Math.random() * bloques.length | 0]));

  /* Al llegar, la memoria se llena y queda fragmentada, lista para jugar. */
  new IntersectionObserver((entradas, io) => {
    if (!entradas.some(e => e.isIntersecting)) return;
    io.disconnect();
    [256, 512, 64, 1024, 256, 128, 512, 64, 256].forEach((n, i) => setTimeout(() => malloc(n), i * 130));
    setTimeout(() => {
      const elegidos = [1, 4, 6].map(k => bloques[k]);
      elegidos.forEach((b, i) => setTimeout(() => { if (bloques.includes(b)) free(b); }, i * 260));
    }, 1700);
  }, { threshold: 0.3 }).observe(lienzo);
}

/* ---------- Proyectos: la imagen sigue a la fila ---------- */
{
  const filas = $$('.work__list li'), fotos = $$('.work__frame img');
  const activar = p => {
    if (fotos.find(f => f.classList.contains('is-on')).dataset.p === p) return;
    fotos.forEach(f => {
      f.classList.toggle('was-on', f.classList.contains('is-on'));
      f.classList.toggle('is-on', f.dataset.p === p);
    });
    filas.forEach(f => f.classList.toggle('is-on', f.dataset.p === p));
  };
  filas.forEach(f => {
    f.addEventListener('pointerenter', () => activar(f.dataset.p));
    f.addEventListener('focusin', () => activar(f.dataset.p));
  });
}

/* ---------- Copiar correo ---------- */
$('#copiar').addEventListener('click', async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText('warexbyDev@gmail.com'); b.textContent = 'Copiada'; }
  catch { b.textContent = 'warexbyDev@gmail.com'; }
  setTimeout(() => { b.textContent = 'Copiar la direcciÃ³n'; }, 2200);
});


