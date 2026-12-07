/* PIXR GTA: in-game cheat menu for the PC builds (GTA III re3, Vice City).
   Same panel as San Andreas: dark list on the left, arrows, Enter, Caps Lock to close.
   A row does not type a code. The engine page runs the game's own function or writes
   a field the build already uses. The game keeps running behind the menu. */
(function () {
  'use strict';

  const TEXT = {
    en: {
      title: 'CHEATS',
      hint: '\u2191\u2193 choose   \u2190\u2192 category   Enter toggle   Caps Lock close',
      on: 'ON', off: 'OFF',
      enabled: 'Enabled: ', disabled: 'Disabled: ',
      applied: 'Applied: ',
      loading: 'Loading: ',
      spawned: 'Spawned: ',
      errRunning: 'Start the game first (get into the city).',
      errEngine: 'This engine build cannot apply that cheat.',
      errFull: 'No free vehicle slot.',
      errCar: 'Get in a vehicle first.',
      errOther: 'That cheat is unavailable right now.',
      groups: {
        player: 'Player and stats', weapons: 'Weapons', wanted: 'Wanted level',
        vehicles: 'Spawn a vehicle', world: 'Weather, time, city', driving: 'Driving',
      },
    },
    fr: {
      title: 'CHEATS',
      hint: '\u2191\u2193 choisir   \u2190\u2192 cat\u00e9gorie   Entr\u00e9e activer   Caps Lock fermer',
      on: 'ON', off: 'OFF',
      enabled: 'Activ\u00e9 : ', disabled: 'D\u00e9sactiv\u00e9 : ',
      applied: 'Appliqu\u00e9 : ',
      loading: 'Chargement : ',
      spawned: 'Apparu : ',
      errRunning: 'Lance d\u2019abord le jeu (entre dans la ville).',
      errEngine: 'Cette version du moteur ne peut pas appliquer ce cheat.',
      errFull: 'Plus de place pour un v\u00e9hicule.',
      errCar: 'Monte d\u2019abord dans un v\u00e9hicule.',
      errOther: 'Ce cheat est indisponible pour le moment.',
      groups: {
        player: 'Joueur et stats', weapons: 'Armes', wanted: 'Niveau de recherche',
        vehicles: 'Faire appara\u00eetre un v\u00e9hicule', world: 'M\u00e9t\u00e9o, heure, ville', driving: 'Conduite',
      },
    },
  };

  const CSS = `
#pixrCheats{position:fixed;z-index:60;left:max(14px,2.5vw);top:max(54px,7vh);bottom:max(14px,5vh);width:min(430px,46vw);
display:none;flex-direction:column;box-sizing:border-box;padding:12px 0 10px;color:#fff;
font-family:"Helvetica Neue",Arial,system-ui,sans-serif;background:rgba(0,0,0,.74);
border:2px solid rgba(255,255,255,.14);border-radius:4px;user-select:none;-webkit-user-select:none;cursor:default}
#pixrCheats.open{display:flex}
#pixrCheats .pc-title{margin:0;padding:0 16px;font-weight:900;font-size:clamp(20px,3.4vmin,30px);letter-spacing:.14em;
text-shadow:2px 2px 0 #000}
#pixrCheats .pc-cat{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px 8px;
border-bottom:2px solid rgba(255,255,255,.14)}
#pixrCheats .pc-arrow{flex:none;width:34px;height:30px;display:grid;place-items:center;border:0;border-radius:3px;
background:transparent;color:#ffd24a;font-size:20px;cursor:pointer}
#pixrCheats .pc-arrow:hover{background:rgba(255,210,74,.18)}
#pixrCheats .pc-catname{flex:1;text-align:center;font-weight:800;font-size:clamp(14px,2.3vmin,19px);letter-spacing:.06em;
text-transform:uppercase;color:#ffd24a;text-shadow:1px 1px 0 #000}
#pixrCheats .pc-list{flex:1;min-height:0;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#ffd24a rgba(255,255,255,.08)}
#pixrCheats .pc-row{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:7px 16px;
font-size:clamp(13px,2.1vmin,17px);font-weight:700;text-shadow:1px 1px 0 #000;cursor:pointer}
#pixrCheats .pc-row .pc-keys{flex:none;font-size:.78em;font-weight:600;color:rgba(255,255,255,.55);letter-spacing:.05em}
#pixrCheats .pc-row.sel{background:rgba(255,196,0,.92);color:#111;text-shadow:none}
#pixrCheats .pc-row.sel .pc-keys{color:rgba(0,0,0,.6)}
#pixrCheats .pc-row .pc-keys.pc-on{color:#6dff8d;font-weight:900}
#pixrCheats .pc-row.sel .pc-keys.pc-on{color:#0b6b22}
#pixrCheats .pc-status{min-height:1.4em;padding:7px 16px 0;font-size:clamp(12px,1.9vmin,15px);font-weight:700;color:#8ee6a0;
text-shadow:1px 1px 0 #000}
#pixrCheats .pc-status.bad{color:#ff9a8a}
#pixrCheats .pc-hint{padding:4px 16px 0;font-size:clamp(11px,1.7vmin,13px);color:rgba(255,255,255,.5)}
@media (max-width:700px){#pixrCheats{width:min(430px,92vw)}}
`;

  const state = {
    open: false,
    root: null, listEl: null, catEl: null, statusEl: null,
    cats: [],
    cat: 0,
    sel: 0,
    host: null,
    on: {},
  };

  let capsPrev = null;
  let capsAt = 0;

  function lang() {
    let l = '';
    try { l = (window.parent && window.parent.document.documentElement.lang) || ''; } catch (_) {}
    if (!l) l = navigator.language || 'en';
    return /^fr/i.test(l) ? 'fr' : 'en';
  }
  const tx = () => TEXT[lang()];

  function build() {
    if (state.root) return;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    const root = document.createElement('div');
    root.id = 'pixrCheats';
    root.setAttribute('role', 'dialog');
    root.innerHTML =
      '<h2 class="pc-title"></h2>' +
      '<div class="pc-cat"><button type="button" class="pc-arrow" data-d="-1" aria-label="Previous">\u25c4</button>' +
      '<div class="pc-catname"></div>' +
      '<button type="button" class="pc-arrow" data-d="1" aria-label="Next">\u25ba</button></div>' +
      '<div class="pc-list"></div><div class="pc-status"></div><div class="pc-hint"></div>';
    document.body.appendChild(root);
    state.root = root;
    state.listEl = root.querySelector('.pc-list');
    state.catEl = root.querySelector('.pc-catname');
    state.statusEl = root.querySelector('.pc-status');
    root.addEventListener('click', (e) => {
      const arrow = e.target.closest && e.target.closest('.pc-arrow');
      if (arrow) { moveCat(Number(arrow.dataset.d)); return; }
      const row = e.target.closest && e.target.closest('.pc-row');
      if (row) { select(Number(row.dataset.i), false); activate(); }
    });
    root.addEventListener('mousemove', (e) => {
      const row = e.target.closest && e.target.closest('.pc-row');
      if (row) {
        const i = Number(row.dataset.i);
        if (i !== state.sel) select(i, false);
      }
    });
    for (const type of ['mousedown', 'mouseup', 'contextmenu', 'wheel']) {
      root.addEventListener(type, (e) => { e.stopPropagation(); }, type === 'wheel' ? { passive: true } : false);
    }
  }

  function rows() {
    const c = state.cats[state.cat];
    return c ? c.items : [];
  }

  function paintStatic() {
    const t = tx();
    state.root.querySelector('.pc-title').textContent = t.title;
    state.root.querySelector('.pc-hint').textContent = t.hint;
  }

  function labelOf(item) {
    return lang() === 'fr' ? item.fr : item.en;
  }

  function paintList() {
    const t = tx();
    const c = state.cats[state.cat];
    state.catEl.textContent = c ? (t.groups[c.id] || c.id) : '';
    const frag = document.createDocumentFragment();
    rows().forEach((item, i) => {
      const row = document.createElement('div');
      row.className = 'pc-row' + (i === state.sel ? ' sel' : '');
      row.dataset.i = String(i);
      const n = document.createElement('span');
      n.textContent = labelOf(item);
      const k = document.createElement('span');
      k.className = 'pc-keys';
      if (item.toggle) {
        const on = !!state.on[item.id];
        k.textContent = on ? t.on : t.off;
        k.classList.toggle('pc-on', on);
      }
      row.append(n, k);
      frag.appendChild(row);
    });
    state.listEl.replaceChildren(frag);
    const el = state.listEl.children[state.sel];
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }

  function select(i, scroll) {
    const n = rows().length;
    if (!n) return;
    state.sel = Math.max(0, Math.min(n - 1, i));
    const kids = state.listEl.children;
    for (let j = 0; j < kids.length; j++) kids[j].classList.toggle('sel', j === state.sel);
    if (scroll !== false) {
      const el = kids[state.sel];
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }
  }

  function moveCat(d) {
    const n = state.cats.length;
    if (!n) return;
    state.cat = (state.cat + d + n) % n;
    state.sel = 0;
    paintList();
    state.listEl.scrollTop = 0;
  }

  function setStatus(msg, bad) {
    state.statusEl.textContent = msg || '';
    state.statusEl.classList.toggle('bad', !!bad);
  }

  function activate() {
    const item = rows()[state.sel];
    if (!item || !state.host || !state.host.apply) return;
    const t = tx();
    let r;
    try { r = state.host.apply(item, !!state.on[item.id]) || { ok: false }; }
    catch (_) { r = { ok: false, error: 'other' }; }
    if (!r.ok) {
      const msg = r.error === 'notrunning' ? t.errRunning
        : r.error === 'engine' ? t.errEngine
        : r.error === 'full' ? t.errFull
        : r.error === 'nocar' ? t.errCar
        : t.errOther;
      setStatus(msg, true);
      return;
    }
    if (item.toggle) {
      state.on[item.id] = !!r.on;
      const kid = state.listEl.children[state.sel];
      if (kid) {
        const k = kid.querySelector('.pc-keys');
        k.textContent = r.on ? t.on : t.off;
        k.classList.toggle('pc-on', !!r.on);
      }
      setStatus((r.on ? t.enabled : t.disabled) + labelOf(item), false);
      return;
    }
    const prefix = r.pending ? t.loading : item.model ? t.spawned : t.applied;
    setStatus(prefix + labelOf(item), false);
  }

  function groupItems(items) {
    const order = ['player', 'weapons', 'wanted', 'driving', 'world', 'vehicles'];
    const cats = [];
    for (const id of order) {
      const list = items.filter((it) => it.group === id);
      if (list.length) cats.push({ id, items: list });
    }
    return cats;
  }

  function open() {
    if (state.open) return;
    build();
    if (!state.cats.length && state.host && state.host.items) state.cats = groupItems(state.host.items);
    state.open = true;
    state.root.classList.add('open');
    paintStatic();
    setStatus('', false);
    paintList();
    if (state.host && state.host.onToggle) state.host.onToggle(true);
  }

  function close() {
    if (!state.open) return;
    state.open = false;
    if (state.root) state.root.classList.remove('open');
    if (state.host && state.host.onToggle) state.host.onToggle(false);
  }

  function toggle() {
    if (state.open) close();
    else open();
  }

  function capsEvent(on) {
    const now = Date.now();
    const changed = on === null || capsPrev === null || on !== capsPrev;
    if (on !== null) capsPrev = on;
    if (changed && now - capsAt > 350) {
      capsAt = now;
      toggle();
    }
  }

  function noteCaps(on) {
    if (typeof on === 'boolean') capsPrev = on;
  }

  function key(type, code, repeat) {
    if (!state.open) return false;
    if (type !== 'keydown') return true;
    switch (code) {
      case 'ArrowUp': case 'KeyW': select(state.sel - 1); break;
      case 'ArrowDown': case 'KeyS': select(state.sel + 1); break;
      case 'PageUp': select(state.sel - 8); break;
      case 'PageDown': select(state.sel + 8); break;
      case 'Home': select(0); break;
      case 'End': select(rows().length - 1); break;
      case 'ArrowLeft': case 'KeyA': if (!repeat) moveCat(-1); break;
      case 'ArrowRight': case 'KeyD': if (!repeat) moveCat(1); break;
      case 'Enter': case 'NumpadEnter': case 'Space': if (!repeat) activate(); break;
      case 'Escape': case 'Backspace':
        if (!repeat && state.host && state.host.requestClose) state.host.requestClose();
        else if (!repeat) close();
        break;
      default: break;
    }
    return true;
  }

  function init(host) {
    state.host = host || null;
    state.cats = host && host.items ? groupItems(host.items) : [];
    state.cat = 0;
    state.sel = 0;
    state.on = {};
  }

  function routeMessage(d) {
    if (!d || typeof d !== "object") return false;
    if (d.event === "pixr-cheats-toggle") { toggle(); return true; }
    if (d.event === "pixr-cheats-close") { close(); return true; }
    if (d.event !== "pixr-key") return false;
    if (d.code === "CapsLock") {
      if (d.type === "keydown" || d.type === "keyup") capsEvent(typeof d.caps === "boolean" ? d.caps : null);
      return true;
    }
    if (d.type === "keydown" && typeof d.caps === "boolean") noteCaps(d.caps);
    if (!state.open) return false;
    key(d.type, d.code, !!d.repeat);
    return true;
  }

  function routeDom(e, type) {
    if (!e) return false;
    if (e.code === "CapsLock" || e.key === "CapsLock") {
      if (type === "keydown" || type === "keyup") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const on = typeof e.getModifierState === "function" ? e.getModifierState("CapsLock") : null;
        capsEvent(on);
      }
      return true;
    }
    if (!state.open) return false;
    const pointer = type === "mousedown" || type === "mouseup" || type === "mousemove"
      || type === "wheel" || type === "pointerdown" || type === "pointermove" || type === "contextmenu";
    if (pointer && e.target && e.target.closest && e.target.closest("#pixrCheats")) return false;
    const tab = e.key === "Tab" || e.code === "Tab";
    if (type === "keydown" && tab && !e.repeat) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      close();
      if (state.host && state.host.onMenu) state.host.onMenu();
      return true;
    }
    if (type === "keydown" || type === "keyup") key(type, e.code || "", !!e.repeat);
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    return true;
  }

  window.PIXR_CHEATS = {
    init, open, close, toggle, key, capsEvent, noteCaps, routeMessage, routeDom,
    isOpen: () => state.open,
  };
})();
