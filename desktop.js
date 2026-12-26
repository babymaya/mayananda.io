/* The home page desktop: a tray that rises at the bottom of the scroll, and one
 * draggable window per page. Separate from main.js so navigation still works if
 * WebGL or the model fails.
 *
 * Client work and 3d come from windows-content.js, which is generated from the
 * layout tool (op2/projects/2026job/site-windows/build_windows.py). A link with
 * data-doc opens its page (laser.html, shaders.html, ...) in a pop-up window
 * instead of going to it; without JavaScript it is an ordinary link.
 */

import { BODIES } from './windows-content.js';

const svg = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

const PLACEHOLDER = '<p class="win-empty">Content to come.</p>';

/* EN/KR. The coding window holds both languages (data-l spans, CSS hides one).
 * A documentation page holds a second <main lang="ko">, written by
 * scripts/i18n-ko.py; a pop-up shows the <main> of the chosen language. The
 * choice is remembered in this browser only. */
let lang = 'en';
try { if (localStorage.getItem('site-lang') === 'ko') lang = 'ko'; } catch { /* storage blocked */ }
document.documentElement.dataset.lang = lang;
const both = (en, ko) => `<span data-l="en">${en}</span><span data-l="ko" lang="ko">${ko}</span>`;

const PAGES = [
    {
        id: 'clientwork', title: 'client work',
        icon: svg('<rect x="3" y="7.5" width="18" height="12.5" rx="1.5"/><path d="M9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2M3 13h18"/>'),
        body: BODIES.clientwork || PLACEHOLDER,
    },
    {
        id: '3d', title: '3d',
        icon: svg('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'),
        body: BODIES['3d'] || PLACEHOLDER,
    },
    {
        id: 'coding', title: 'coding',
        icon: svg('<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/>'),
        lang: true,
        body: `<p class="code-intro">${both('ai driven coding projects', 'AI 기반 코딩 프로젝트')}</p>
            <div class="code-grid">
                <a class="code-cell" href="/houdini.html" data-doc>
                    <img data-src="https://res.cloudinary.com/dpzz06lzn/image/upload/f_auto,q_auto,w_640/v1794212457/pen_roundtrip_z23cdy.png" alt="">
                    <b>${both('Houdini', 'Houdini')}</b>
                </a>
                <a class="code-cell" href="/games.html" data-doc>
                    <img data-src="/media/games/rings/TAO_04_chains_lit.webp" alt="">
                    <b>${both('Games', '게임')}</b>
                </a>
                <a class="code-cell" href="/ue5.html" data-doc>
                    <img data-src="/media/ue5/01_niagara_50000.webp" alt="">
                    <b>${both('Unreal Engine 5', 'Unreal Engine 5')}</b>
                </a>
                <a class="code-cell" href="/laser.html" data-doc>
                    <img data-src="https://res.cloudinary.com/dpzz06lzn/image/upload/f_auto,q_auto,w_640/v1794214422/follow_083203_05_n1_20261031_083225_p7_ivjbod.jpg" alt="">
                    <b>${both('Tracking to Laser', '움직임 추적 및 레이저 시각화')}</b>
                </a>
                <a class="code-cell" href="/shaders.html" data-doc>
                    <img data-src="https://res.cloudinary.com/dpzz06lzn/image/upload/f_auto,q_auto,w_640/v1794306579/Screenshot_2026-11-10_172548_y2kmbf.png" alt="">
                    <b>${both('Shader Studio', '셰이더 스튜디오')}</b>
                </a>
            </div>`,
    },
    {
        id: 'about', title: 'about',
        icon: svg('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1-4 4-6 7.5-6s6.500 2 7.500 6"/>'),
        body: `${BODIES.about || PLACEHOLDER}
            <p class="about-contact">email: <a href="mailto:mayalilananda@gmail.com">mayalilananda@gmail.com</a></p>
            <p>ig: <a href="https://instagram.com/sri_mayananda" target="_blank" rel="noopener">@sri_mayananda</a></p>`,
    },
];

const TRAY_H = 48;
const KEEP_VISIBLE = 96;       // pixels of a title bar that must stay on screen
const BOTTOM_SLACK = 12;       // phone address bars change the height slightly
const CASCADE = 28;

const tray = document.createElement('div');
tray.id = 'tray';
tray.setAttribute('role', 'toolbar');
tray.setAttribute('aria-label', 'Pages');
tray.inert = true;
document.body.appendChild(tray);

const wins = new Map();        // id -> { el, button, x, y, state, doc }
let topZ = 100;
let focusedId = null;
let docCount = 0;

const anyOpen = () => [...wins.values()].some((w) => w.state !== 'closed');

/* The Game of Life overlay is on while the tray is up. Its code loads the first
 * time it is needed, so it costs nothing on the first page load. */
let overlay = null;
let overlayLoading = false;
let overlayWanted = false;

function setOverlay(on) {
    overlayWanted = on;
    if (overlay) { overlay.setActive(on); return; }
    if (!on || overlayLoading) return;
    overlayLoading = true;
    import('./fx/overlay-life.js')
        .then((m) => {
            overlay = m.createOverlay();
            if (overlay) overlay.setActive(overlayWanted);
        })
        .catch((err) => console.warn('[overlay] unavailable:', err));
}

/* Three red chevrons near the bottom that blink while the page waits for a
 * scroll. They hide while the tray is up. Drawn in the cells of the home Game
 * of Life (fx/overlay-life.js: lifeCell 6 css px, GAP 0.15, solid red), and
 * placed on the same grid, which starts at the bottom-left corner of the screen. */
const HINT_CELL = 6;           // = SETTINGS.lifeCell in fx/overlay-life.js
const HINT_GAP = 0.15;         // = GAP in fx/overlay-life.js
const CHEVRON = ['XX...XX', '.XX.XX.', '..XXX..', '...X...'];
const hint = document.createElement('div');
hint.id = 'scroll-hint';
hint.setAttribute('aria-hidden', 'true');
{
    const cols = CHEVRON[0].length, rows = CHEVRON.length;
    const size = HINT_CELL * (1 - HINT_GAP);
    // The gap sits on the left and bottom of each cell, as in the shader.
    const rects = CHEVRON.flatMap((line, y) => [...line].map((c, x) => (c === 'X'
        ? `<rect x="${x * HINT_CELL + HINT_CELL * HINT_GAP}" y="${y * HINT_CELL}" width="${size}" height="${size}"/>` : ''))).join('');
    const svg = `<svg width="${cols * HINT_CELL}" height="${rows * HINT_CELL}" viewBox="0 0 ${cols * HINT_CELL} ${rows * HINT_CELL}" shape-rendering="crispEdges" fill="currentColor">${rects}</svg>`;
    hint.innerHTML = svg + svg + svg;
}
// First in <body> and at z-index 0, like the rings canvas (main.js appends it
// later), so the 3d object draws over the arrows.
document.body.prepend(hint);

/* Centred, 10 % of the screen height above the bottom, snapped to the life grid. */
function placeHint() {
    const w = hint.offsetWidth, h = hint.offsetHeight;
    const snap = (v) => Math.round(v / HINT_CELL) * HINT_CELL;
    const left = snap((window.innerWidth - w) / 2);
    const bottom = snap(window.innerHeight * 0.10 + 18);
    hint.style.left = `${left}px`;
    // From the top, so the cell rows match a grid that starts at the bottom edge.
    hint.style.top = `${window.innerHeight - bottom - h}px`;
}
placeHint();
window.addEventListener('resize', placeHint);

/* The first time the visitor scrolls to the bottom, every tray window opens, so
 * nobody misses that they exist. About opens last and lands on top. */
const SHOW_STEP = 110;         // ms between two windows
let allShown = false;

/* Where the windows land. With enough free space: one in each of three corners
 * and About in the centre. On a phone: a cascade that leaves each title bar
 * visible above the next window. */
const CORNERS = [[0, 0], [1, 0], [0, 1], [0.5, 0.5]];
function spreadPosition(index, width, height) {
    const freeX = Math.max(0, window.innerWidth - width);
    const freeY = Math.max(0, window.innerHeight - TRAY_H - height);
    const last = CORNERS.length - 1;
    const roomy = freeX >= 260 && freeY >= 110;
    const spanX = Math.min(freeX - (roomy ? 32 : 0), 1100);
    const spanY = roomy ? Math.min(freeY - 24, 520) : Math.min(freeY, last * 38);
    const [fx, fy] = roomy ? CORNERS[index] : [index / last, index / last];
    return [(freeX - spanX) / 2 + spanX * fx, (freeY - spanY) / 2 + spanY * fy];
}

function showAll() {
    const order = PAGES.map((page) => page.id);     // About is the last page
    order.forEach((id, i) => setTimeout(() => {
        const w = wins.get(id);
        if (w.state !== 'open') openWin(id, 0, i);
        else if (id === 'about') focusWin(id);
    }, i * SHOW_STEP));
}

function updateTray() {
    const doc = document.documentElement;
    const atBottom = window.scrollY + window.innerHeight >= doc.scrollHeight - BOTTOM_SLACK;
    const show = atBottom || anyOpen();
    tray.classList.toggle('show', show);
    tray.inert = !show;
    hint.classList.toggle('gone', show);
    if (show !== overlayWanted) setOverlay(show);
    if (atBottom && !allShown && window.scrollY > 0 && wins.has('about')) {
        allShown = true;
        setTimeout(showAll, 260);   // after the tray has risen, so each window grows out of its icon
    }
}

function applyPosition(w) {
    w.el.style.transform = `translate3d(${w.x}px, ${w.y}px, 0)`;
}

function clampPosition(w) {
    const width = w.el.offsetWidth;
    const maxY = Math.max(0, window.innerHeight - TRAY_H - 36);
    w.x = Math.min(window.innerWidth - KEEP_VISIBLE, Math.max(KEEP_VISIBLE - width, w.x));
    w.y = Math.min(maxY, Math.max(0, w.y));
    applyPosition(w);
}

function refreshButtons() {
    for (const [id, w] of wins) {
        const focused = id === focusedId && w.state === 'open';
        w.el.classList.toggle('focused', focused);
        if (!w.button) continue;
        w.button.classList.toggle('open', w.state !== 'closed');
        w.button.classList.toggle('active', focused);
        w.button.setAttribute('aria-pressed', w.state === 'open' ? 'true' : 'false');
    }
}

function focusWin(id) {
    const w = wins.get(id);
    focusedId = id;
    w.el.style.zIndex = String(++topZ);
    refreshButtons();
}

function focusNext() {
    let best = null;
    let bestZ = -1;
    for (const [id, w] of wins) {
        const z = Number(w.el.style.zIndex || 0);
        if (w.state === 'open' && z > bestZ) { best = id; bestZ = z; }
    }
    focusedId = best;
    refreshButtons();
}

/* ---- halftone previews -------------------------------------------------
 * While a window image or video loads, it shows red dots on black, made from a
 * 48 px Cloudinary copy (about 1 KB): one dot per pixel, dot area = brightness.
 * Only media with data-src (the home windows) get one. A file that is not on
 * Cloudinary gets no preview. */
const HT_W = 48;               // dots across
const HT_CELL = 10;            // px per dot in the drawn preview
const HT_RED = '#c10f0f';
const htCache = new Map();     // tiny url -> Promise<data url | null>

function tinySrc(src) {
    const m = src.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/)(image|video)\/upload\/(?:[^/]+\/)?(v\d+\/[^?#]+)$/);
    if (!m) return null;
    const [, base, kind, path] = m;
    if (kind === 'video') return `${base}video/upload/w_${HT_W},so_0,q_auto:low/${path.replace(/\.[^./]+$/, '.jpg')}`;
    return `${base}image/upload/w_${HT_W},q_auto:low,f_jpg/${path}`;
}

function drawHalftone(img) {
    const gw = img.naturalWidth, gh = img.naturalHeight;
    if (!gw || !gh) return null;
    const src = document.createElement('canvas');
    src.width = gw; src.height = gh;
    const sctx = src.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(img, 0, 0);
    const px = sctx.getImageData(0, 0, gw, gh).data;   // needs CORS (Cloudinary sends *)
    const out = document.createElement('canvas');
    out.width = gw * HT_CELL; out.height = gh * HT_CELL;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.fillStyle = HT_RED;
    const rMax = HT_CELL * 0.62;   // a little over half a cell, so white areas join up
    for (let y = 0; y < gh; y++) {
        const shift = (y & 1) ? HT_CELL / 2 : 0;          // offset rows, like print
        for (let x = 0; x < gw; x++) {
            const i = (y * gw + x) * 4;
            const lum = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
            const r = rMax * Math.sqrt(lum);               // dot area follows brightness
            if (r < 0.6) continue;
            ctx.beginPath();
            ctx.arc(x * HT_CELL + HT_CELL / 2 + shift, y * HT_CELL + HT_CELL / 2, r, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    return out.toDataURL('image/png');
}

function halftoneFor(tiny) {
    if (!htCache.has(tiny)) {
        htCache.set(tiny, new Promise((resolve) => {
            const t = new Image();
            t.crossOrigin = 'anonymous';
            t.onload = () => { try { resolve(drawHalftone(t)); } catch { resolve(null); } };
            t.onerror = () => resolve(null);
            t.src = tiny;
        }));
    }
    return htCache.get(tiny);
}

const HT_WAIT = 1500;          // ms to wait for the dots before the full file starts anyway

/* The dots go on the frame behind the media (.cw-media, else the element), and
 * the real image or video loads over them. They are removed when it is in, so
 * they never show through a transparent PNG. */
function showDots(m, url) {
    const frame = m.closest('.cw-media') || m;
    frame.style.backgroundImage = `url("${url}")`;
    frame.classList.add('ht');
    const clear = () => { frame.classList.remove('ht'); frame.style.backgroundImage = ''; };
    if (m.tagName === 'VIDEO') m.addEventListener('loadeddata', clear, { once: true });
    else { m.addEventListener('load', clear, { once: true }); m.addEventListener('error', clear, { once: true }); }
}

function startFull(m, src) {
    if (m.src) return;
    m.src = src;
    if (m.tagName === 'VIDEO' && !m.closest('[hidden]')) m.play().catch(() => {});
}

/* Images and videos carry data-src until their window first opens, so a closed
 * window downloads only the small copies (warmDots). When the window opens, the
 * dots show first and the full file starts after them: if both started at once,
 * the 70+ full downloads would arrive before the small copies. */
function loadOne(m) {
    const src = m.dataset.src;
    if (!src) return;                   // already started
    m.dataset.full = src;               // the viewer uses it if the full file has not started
    m.removeAttribute('data-src');
    const tiny = tinySrc(src);
    if (!tiny) { startFull(m, src); return; }
    const timer = setTimeout(() => startFull(m, src), HT_WAIT);
    halftoneFor(tiny).then((url) => {
        clearTimeout(timer);
        if (url && !m.src) showDots(m, url);
        startFull(m, src);
    });
}

function loadMedia(root) {
    root.querySelectorAll('[data-src]').forEach(loadOne);
}

/* When all windows open at once, each loads only the media in view (and a
 * little below it), and the rest as the visitor scrolls that window. */
function loadMediaInView(root) {
    const seen = new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); loadOne(e.target); }
    }, { root: root.querySelector('.win-body'), rootMargin: '300px 0px' });
    root.querySelectorAll('[data-src]').forEach((m) => seen.observe(m));
}

/* Fetch the small copies and draw the dots while the page is idle, so they are
 * ready before a window opens. About 80 requests of ~1 KB. */
function warmDots() {
    const urls = [...document.querySelectorAll('.win [data-src]')]
        .map((m) => tinySrc(m.dataset.src)).filter(Boolean);
    const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 200));
    let i = 0;
    // Four chains, one request each at a time, so the page's own downloads come first.
    const worker = () => {
        if (i >= urls.length) return;
        halftoneFor(urls[i++]).then(() => idle(worker));
    };
    idle(() => { for (let n = 0; n < 4; n++) worker(); });
}

function setVideosPlaying(w, on) {
    w.el.querySelectorAll('video').forEach((v) => {
        if (on && v.src) v.play().catch(() => {});
        else v.pause();
    });
}

/* A hidden window (display: none) loses its scroll position in the browser, so
 * hideWin stores it and openWin puts it back. */
/* ---- open / close animation --------------------------------------------
 * A window grows out of its tray icon to its full size, and shrinks back into
 * the icon when it is minimized or closed. A pop-up has no tray icon; it uses
 * the coding icon, where its links are. */
const ANIM_MS = 240;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

function iconRect(w) {
    const btn = w.button || wins.get('coding')?.button;
    if (!btn || !tray.classList.contains('show')) return null;
    const r = btn.getBoundingClientRect();
    return r.width ? r : null;
}

function animateWin(w, opening, done) {
    if (w.anim) { w.anim.onfinish = null; w.anim.cancel(); w.anim = null; }
    const r = !reduceMotion.matches && iconRect(w);
    if (!r || !w.el.animate) { if (done) done(); return; }
    const width = w.el.offsetWidth || 1, height = w.el.offsetHeight || 1;
    const icon = `translate3d(${r.left}px, ${r.top}px, 0) scale(${r.width / width}, ${r.height / height})`;
    const full = `translate3d(${w.x}px, ${w.y}px, 0) scale(1, 1)`;
    w.el.style.transformOrigin = '0 0';
    const frames = [{ transform: icon, opacity: 0.25 }, { transform: full, opacity: 1 }];
    w.anim = w.el.animate(opening ? frames : frames.reverse(), { duration: ANIM_MS, easing: 'cubic-bezier(.2, .7, .3, 1)' });
    w.anim.onfinish = () => { w.anim = null; if (done) done(); };
}

/* spreadIndex is set only by showAll. */
function openWin(id, offsetIndex, spreadIndex = null) {
    const w = wins.get(id);
    const first = w.state === 'closed' && !w.placed;
    w.state = 'open';
    w.el.hidden = false;
    if (w.scroll) w.el.querySelector('.win-body').scrollTop = w.scroll;
    if (spreadIndex === null) loadMedia(w.el);
    else loadMediaInView(w.el);
    setVideosPlaying(w, true);
    if (first) {
        const width = w.el.offsetWidth;
        const height = w.el.offsetHeight;
        if (spreadIndex !== null) {
            [w.x, w.y] = spreadPosition(spreadIndex, width, height);
        } else {
            const offset = offsetIndex * CASCADE;
            w.x = (window.innerWidth - width) / 2 + offset;
            w.y = Math.max(12, (window.innerHeight - TRAY_H - height) / 2 + offset);
        }
        w.placed = true;
    }
    clampPosition(w);
    focusWin(id);
    updateTray();
    animateWin(w, true);
}

function hideWin(id, state) {
    const w = wins.get(id);
    if (w.state === 'open') w.scroll = w.el.querySelector('.win-body').scrollTop;
    w.state = state;
    // Hidden only when the shrink ends, and only if nothing opened it again.
    animateWin(w, false, () => { if (w.state !== 'open') w.el.hidden = true; });
    setVideosPlaying(w, false);
    if (focusedId === id) focusNext();
    refreshButtons();
    updateTray();
}

function makeDraggable(w, bar) {
    let drag = null;

    bar.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button') || e.button !== 0) return;
        drag = { px: e.clientX, py: e.clientY, x: w.x, y: w.y };
        bar.setPointerCapture(e.pointerId);
        w.el.classList.add('dragging');
    });
    bar.addEventListener('pointermove', (e) => {
        if (!drag) return;
        w.x = drag.x + e.clientX - drag.px;
        w.y = drag.y + e.clientY - drag.py;
        clampPosition(w);
    });
    const end = () => { drag = null; w.el.classList.remove('dragging'); };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
}

/* One window element. A tray window has a tray button and can be minimized; a
 * document pop-up has no button, so it only closes. */
function createWin(id, title, body, { button = null, doc = false, langBtn = false } = {}) {
    const el = document.createElement('section');
    el.className = doc ? 'win win-doc' : 'win';
    el.hidden = true;
    el.setAttribute('aria-label', title);
    el.innerHTML = `
        <header class="win-bar">
            <span class="win-title"></span>
            ${langBtn ? '<button type="button" class="win-btn win-lang" data-act="lang" aria-label="Language: English or Korean"><span data-show="en">EN</span>/<span data-show="ko">KR</span></button>' : ''}
            ${doc ? '' : '<button type="button" class="win-btn" data-act="min">_</button>'}
            <button type="button" class="win-btn" data-act="close">&times;</button>
        </header>
        <div class="win-body${doc ? ' page' : ''}">${body}</div>`;
    el.querySelector('.win-title').textContent = title;
    el.querySelector('[data-act="close"]').setAttribute('aria-label', `Close ${title}`);
    document.body.appendChild(el);

    const w = { el, button, x: 0, y: 0, state: 'closed', doc, placed: false };
    wins.set(id, w);

    makeDraggable(w, el.querySelector('.win-bar'));
    el.addEventListener('pointerdown', () => focusWin(id));
    const min = el.querySelector('[data-act="min"]');
    if (min) {
        min.setAttribute('aria-label', `Minimize ${title}`);
        min.addEventListener('click', () => hideWin(id, 'minimized'));
    }
    el.querySelector('[data-act="close"]').addEventListener('click', () => hideWin(id, 'closed'));
    el.querySelector('[data-act="lang"]')?.addEventListener('click', () => setLang(lang === 'en' ? 'ko' : 'en'));
    return w;
}

PAGES.forEach((page, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tray-item';
    button.innerHTML = `${page.icon}<span>${page.title}</span>`;
    tray.appendChild(button);

    const w = createWin(page.id, page.title, page.body, { button, langBtn: !!page.lang });
    const offsetIndex = index - (PAGES.length - 1) / 2;

    // The same rules as a desktop taskbar: open it, bring it forward, or hide it.
    button.addEventListener('click', () => {
        if (w.state !== 'open') openWin(page.id, offsetIndex);
        else if (focusedId === page.id) hideWin(page.id, 'minimized');
        else focusWin(page.id);
    });
});

/* ---- the About window --------------------------------------------------
 * The text and the image come from windows-content.js (generated, do not edit
 * it). Here the image moves to the top, centred, and the proficiency table is
 * added at the end. This table is its only copy (about.html was removed
 * 2026-12-02). Order: oldest start year first. */
const PROFICIENCY = [
    ['Unreal', 'Advanced', 2015],
    ['Maya', 'Advanced', 2015],
    ['Adobe suite', 'Advanced', 2015],
    ['ZBrush', 'Advanced', 2017],
    ['Houdini', 'Advanced', 2018],
    ['VEX', 'Intermediate-Advanced', 2018],
    ['Python', 'Advanced', 2018],
    ['TouchDesigner', 'Intermediate', 2018],
    ['Linux (bash, headless DCC)', 'Intermediate', 2019],
    ['Go', 'Intermediate', 2020],
    ['C', 'Intermediate', 2020],
    ['Three.js / WebGL', 'Intermediate', 2020],
    ['PowerShell', 'Advanced', 2021],
    ['Perforce', 'Familiar', 2021],
];
{
    const about = wins.get('about');
    const body = about.el.querySelector('.win-body');
    about.el.classList.add('win-about');
    const group = body.querySelector('.cw-group');
    if (group) body.prepend(group);
    // A div with class "page" gives the table the content-page table style.
    // Tools with the same level and start year share one row (first-seen order).
    const SHORT = { 'Intermediate-Advanced': 'Int–Adv' };
    const rows = new Map();
    for (const [tool, level, year] of PROFICIENCY) {
        const key = `${level}|${year}`;
        if (!rows.has(key)) rows.set(key, { tools: [], level, year });
        rows.get(key).tools.push(tool);
    }
    const box = document.createElement('div');
    box.className = 'page about-prof';
    box.innerHTML = `<h2>proficiency</h2>
        <table>
            <thead><tr><th scope="col">Tool</th><th scope="col">Level · since</th></tr></thead>
            <tbody>${[...rows.values()].map(({ tools, level, year }) =>
                `<tr><td>${tools.join(', ')}</td><td class="level">${SHORT[level] || level} · ${year}</td></tr>`).join('')}</tbody>
        </table>`;
    body.appendChild(box);
}

/* ---- document pop-ups --------------------------------------------------
 * The page is fetched and its <main> is shown in a window. Links between the
 * documentation pages (for example the Houdini section links) open as pop-ups
 * too. Image links (.tiles) still open the full image in a new tab. */

function isDocLink(a) {
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return false;
    const url = new URL(a.href, location.href);
    return url.origin === location.origin && url.pathname.endsWith('.html');
}

function setLang(next) {
    lang = next;
    document.documentElement.dataset.lang = lang;
    try { localStorage.setItem('site-lang', lang); } catch { /* storage blocked */ }
    // Open pop-ups load their page again in the new language.
    for (const w of wins.values()) if (w.doc && w.path) loadDoc(w, w.path);
}

async function loadDoc(w, path) {
    w.path = path;
    const body = w.el.querySelector('.win-body');
    try {
        // no-cache: always check the server, so an edited page never shows from an old copy.
        const res = await fetch(path, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const page = new DOMParser().parseFromString(await res.text(), 'text/html');
        const main = (lang === 'ko' && page.querySelector('main[lang="ko"]'))
            || page.querySelector('main:not([lang="ko"])') || page.querySelector('main');
        if (!main) throw new Error('no <main>');
        body.lang = main.lang === 'ko' ? 'ko' : 'en';
        main.querySelectorAll('.back').forEach((n) => n.remove());
        // Lazy images in a scrolling window load as they come into view.
        main.querySelectorAll('img').forEach((img) => { img.loading = 'lazy'; });
        body.innerHTML = main.innerHTML;
        const h1 = main.querySelector('h1');
        if (h1) w.el.querySelector('.win-title').textContent = h1.textContent.trim();
        body.scrollTop = 0;
        w.scroll = 0;                   // a new page starts at the top
    } catch (err) {
        console.warn('[doc] could not load', path, err);
        body.innerHTML = `<p>This page did not load. <a href="${path}">Open it as a page</a>.</p>`;
    }
}

function openDoc(path, title) {
    const id = `doc:${path}`;
    if (!wins.has(id)) {
        const w = createWin(id, title || path, '<p class="win-empty">Loading&hellip;</p>', { doc: true, langBtn: true });
        loadDoc(w, path);
    }
    const w = wins.get(id);
    if (w.state !== 'open') openWin(id, (docCount++ % 4) - 1.5);
    else focusWin(id);
}

/* ---- media viewer ------------------------------------------------------
 * A click on an image or video in a window shows it over the whole page: no
 * window bar, one red close button at the top right. The caption (if the piece
 * has one) slides up when the mouse comes near the bottom of the screen; on a
 * touch screen a tap on the media shows or hides it. */

const CAPTION_ZONE = 140;      // px from the bottom edge that bring the caption up

const viewer = document.createElement('div');
viewer.id = 'viewer';
viewer.hidden = true;
viewer.setAttribute('role', 'dialog');
viewer.setAttribute('aria-modal', 'true');
viewer.setAttribute('aria-label', 'Media viewer');
viewer.innerHTML = `
    <div class="viewer-stage"></div>
    <button type="button" class="viewer-close" aria-label="Close">&times;</button>
    <div class="viewer-cap"></div>`;
document.body.appendChild(viewer);

const vStage = viewer.querySelector('.viewer-stage');
const vCap = viewer.querySelector('.viewer-cap');
const vClose = viewer.querySelector('.viewer-close');
let viewerReturn = null;

/* Larger copies than the window uses. */
const bigSrc = (src) => src
    .replace('/image/upload/f_auto,q_auto,w_1200/', '/image/upload/f_auto,q_auto,w_2000/')
    .replace('/image/upload/f_auto,q_auto,w_640/', '/image/upload/f_auto,q_auto,w_2000/')
    .replace('/video/upload/q_auto:low,w_640/', '/video/upload/q_auto,w_1280/');

function openViewer(media, caption) {
    const src = media.currentSrc || media.src || media.dataset.full || media.dataset.src;
    if (!src) return;
    vStage.textContent = '';
    let el;
    if (media.tagName === 'VIDEO') {
        el = document.createElement('video');
        Object.assign(el, { muted: true, loop: true, playsInline: true, autoplay: true });
        el.poster = '';
        el.crossOrigin = 'anonymous';   // the overlay reads its last frame (imprint)
        el.src = bigSrc(src);
        // Fall back to the copy the window already loaded if the large one fails.
        el.addEventListener('error', () => { if (el.src !== src) el.src = src; }, { once: true });
    } else {
        el = document.createElement('img');
        el.alt = media.alt || '';
        el.crossOrigin = 'anonymous';   // the overlay reads its pixels (imprint)
        el.src = bigSrc(src);
        el.addEventListener('error', () => { if (el.src !== src) el.src = src; }, { once: true });
    }
    // Red-dot halftone at full size behind the picture until the large file is
    // in, so the viewer never shows a black screen while it loads.
    const tiny = tinySrc(media.dataset.full || src);
    if (tiny) {
        const dots = document.createElement('img');
        dots.className = 'viewer-dots';
        dots.alt = '';
        let loaded = false;
        const drop = () => { loaded = true; dots.remove(); };
        el.addEventListener(el.tagName === 'VIDEO' ? 'loadeddata' : 'load', drop, { once: true });
        halftoneFor(tiny).then((url) => { if (url && !loaded) dots.src = url; });
        vStage.appendChild(dots);
    }
    el.classList.add('viewer-media');
    vStage.appendChild(el);
    vCap.innerHTML = caption || '';
    viewer.classList.toggle('has-cap', !!caption);
    viewer.classList.remove('cap-up');
    viewerReturn = document.activeElement;
    viewer.hidden = false;
    document.documentElement.classList.add('viewer-open');
    vClose.focus({ preventScroll: true });
}

/* The box the picture fills inside its element (object-fit: contain), css px. */
function pictureRect(el) {
    const r = el.getBoundingClientRect();
    const nw = el.naturalWidth || el.videoWidth, nh = el.naturalHeight || el.videoHeight;
    if (!nw || !nh || !r.width || !r.height) return null;
    const s = Math.min(r.width / nw, r.height / nh);
    const w = nw * s, h = nh * s;
    return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h };
}

function closeViewer() {
    if (viewer.hidden) return;
    // Imprint the picture (a video: the frame on screen now) on the life pattern,
    // where it was shown. Measured before the viewer hides.
    const media = vStage.querySelector('.viewer-media');
    const ready = media && (media.tagName === 'VIDEO' ? media.readyState >= 2 : media.complete);
    if (overlay && ready) overlay.imprint(media, pictureRect(media));
    viewer.hidden = true;
    vStage.textContent = '';            // stops a video and frees it
    document.documentElement.classList.remove('viewer-open');
    if (viewerReturn && viewerReturn.focus) viewerReturn.focus({ preventScroll: true });
    viewerReturn = null;
}

vClose.addEventListener('click', closeViewer);
viewer.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !viewer.classList.contains('has-cap')) return;
    viewer.classList.toggle('cap-up', e.clientY > window.innerHeight - CAPTION_ZONE);
});
viewer.addEventListener('pointerleave', () => viewer.classList.remove('cap-up'));
viewer.addEventListener('click', (e) => {
    if (e.target.closest('.viewer-close') || e.target.closest('.viewer-cap')) return;
    if (viewer.classList.contains('has-cap') && matchMedia('(hover: none)').matches) {
        viewer.classList.toggle('cap-up');
    }
});
// Capture phase, so Escape closes the viewer and not the window under it.
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !viewer.hidden) { e.stopImmediatePropagation(); closeViewer(); }
}, true);

/* Media in a window that opens the viewer: the client work and 3d pieces, the
 * image tiles of the documentation pop-ups, and figures in those pages. */
function viewerTarget(target) {
    const body = target.closest('.win-body');
    if (!body) return null;
    const media = target.closest('.cw-media img, .cw-media video, .tiles a, .win-body.page figure img, .win-body.page figure video');
    if (!media) return null;
    const el = media.tagName === 'A' ? media.querySelector('img, video') : media;
    if (!el) return null;
    const cap = media.closest('figure')?.querySelector('figcaption');
    return { el, caption: cap ? cap.innerHTML : '' };
}

document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const hit = viewerTarget(e.target);
    if (!hit) return;
    e.preventDefault();
    openViewer(hit.el, hit.caption);
    // From the coding window or a doc pop-up, the windows stay open under the
    // viewer, so they are still there when the image closes (user, 2026-12-07).
    const from = e.target.closest('.win');
    if (from && (from === wins.get('coding')?.el || from.classList.contains('win-doc'))) return;
    // Elsewhere (client work, 3d) all open windows go to the tray; each keeps
    // its scroll position.
    for (const [id, w] of wins) if (w.state === 'open') hideWin(id, 'minimized');
});

document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a');
    if (!a || !a.closest('.win-body')) return;
    if (!(a.hasAttribute('data-doc') || isDocLink(a))) return;
    e.preventDefault();
    const url = new URL(a.href, location.href);
    const title = a.querySelector(`b [data-l="${lang}"]`)?.textContent
        || a.querySelector('b')?.textContent || a.textContent.trim();
    // A link inside a pop-up (for example the Houdini section links) changes the
    // page in that same window; a link anywhere else opens a pop-up.
    const docWin = a.closest('.win-doc');
    const w = docWin && [...wins.values()].find((x) => x.el === docWin);
    if (w) { loadDoc(w, url.pathname); focusWin([...wins].find(([, x]) => x === w)[0]); return; }
    openDoc(url.pathname, title);
});

window.addEventListener('scroll', updateTray, { passive: true });
window.addEventListener('resize', () => {
    for (const w of wins.values()) if (w.state === 'open') clampPosition(w);
    updateTray();
});
new ResizeObserver(updateTray).observe(document.body);
if (document.readyState === 'complete') warmDots();
else window.addEventListener('load', warmDots, { once: true });
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && focusedId) hideWin(focusedId, 'closed');
});
updateTray();
