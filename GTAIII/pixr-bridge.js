/**
 * PIXR menu bridge for the GTA III engine.
 * Cheats are typed into the game. Save/load call real PcSaveHelper
 * slots via EMSCRIPTEN exports (same UX as Vice City). Touch and
 * the physical pad stay the engine's own controls.
 */
(function () {
  if (new URLSearchParams(location.search).get("pixr") !== "1") return;

  const post = (data, transfer) => {
    try {
      window.parent?.postMessage(data, "*", transfer);
    } catch (_) {}
  };

  function keyEvent(type, key, code, keyCode) {
    const ev = new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true });
    try {
      Object.defineProperty(ev, "keyCode", { get: () => keyCode });
      Object.defineProperty(ev, "which", { get: () => keyCode });
    } catch (_) {}
    return ev;
  }

  function dispatchKey(type, key, code, keyCode) {
    const ev = keyEvent(type, key, code, keyCode);
    const canvas = document.getElementById("canvas");
    window.dispatchEvent(ev);
    canvas?.dispatchEvent(ev);
  }

  let cheatQueue = Promise.resolve();

  function typeCode(code) {
    const text = String(code || "").toUpperCase();
    cheatQueue = cheatQueue.then(async () => {
      for (const ch of text) {
        if (ch < "A" || ch > "Z") continue;
        const keyCode = ch.charCodeAt(0);
        dispatchKey("keydown", ch, "Key" + ch, keyCode);
        await new Promise((r) => setTimeout(r, 30));
        dispatchKey("keyup", ch, "Key" + ch, keyCode);
        await new Promise((r) => setTimeout(r, 45));
      }
    });
    return cheatQueue;
  }

  function releasePad() {
    const pads = window.__pixrEmu?.emulatedGamepads || window.gamepadEmulator?.emulatedGamepads;
    const pad = pads && pads[0];
    if (!pad) return;
    try {
      if (pad.buttons) {
        for (let i = 0; i < pad.buttons.length; i++) {
          pad.buttons[i] = { pressed: false, touched: false, value: 0 };
        }
      }
      if (pad.axes) {
        for (let i = 0; i < pad.axes.length; i++) pad.axes[i] = 0;
      }
    } catch (_) {}
  }

  function slotFromName(name) {
    const m = String(name || "").match(/^GTA3sf(\d)\.b$/i);
    return m ? Number(m[1]) : 0;
  }

  const SAVE_ROOTS = ["/saves", "/gamefiles/userfiles", "/userfiles", "/gta3-assets/local/userfiles"];

  function listSlotInfo() {
    const FS = window.Module && window.Module.FS;
    const slots = [];
    if (!FS) return slots;
    for (const root of SAVE_ROOTS) {
      let names = [];
      try { names = FS.readdir(root); } catch (_) { continue; }
      for (const name of names) {
        const slot = slotFromName(name);
        if (!slot) continue;
        try {
          const st = FS.stat(root + "/" + name);
          slots.push({ slot, name, size: st.size || 0, root });
        } catch (_) {}
      }
    }
    return slots;
  }

  async function syncFs() {
    const FS = window.Module && window.Module.FS;
    await new Promise((resolve) => {
      try { FS.syncfs(false, () => resolve()); } catch (_) { resolve(); }
    });
  }

  function savePathFor(slot) {
    return `/saves/GTA3sf${slot}.b`;
  }

  function readSaveBytes(path) {
    const FS = window.Module && window.Module.FS;
    if (!FS) return null;
    try {
      const data = FS.readFile(path);
      return data && data.length ? new Uint8Array(data) : null;
    } catch (_) {
      return null;
    }
  }

  function writeSaveBytes(bytes, path) {
    const FS = window.Module && window.Module.FS;
    if (!FS || !bytes) return;
    try { FS.mkdir("/saves"); } catch (_) {}
    FS.writeFile(path, bytes);
  }

  const MENU_ACTIVE = 2071137;
  const MENU_SAVE_ACTIVE = 2071971;
  const MENU_WANT_LOAD = 2071972;
  const MENU_SCREEN = 2072216;
  const MENU_SLOT = 2072236;
  const MENU_LOAD_ARMED = 4339740;
  const MENU_PAGE_LOAD = 14;

  function menuHeap() {
    const mem = cheatMemory();
    return mem && mem.buffer ? new Uint8Array(mem.buffer) : null;
  }

  // Ask the running menu to load this 0-based slot. Process() does the
  // validity check and the restart; a missing file never counts as loaded.
  async function requestMenuLoad(slot0) {
    const heap = menuHeap();
    if (!heap || slot0 < 0 || slot0 > 7) return false;
    const armedBefore = heap[MENU_LOAD_ARMED];
    const view = new DataView(heap.buffer);
    heap[MENU_ACTIVE] = 1;
    heap[MENU_SAVE_ACTIVE] = 1;
    view.setInt32(MENU_SLOT, slot0, true);
    view.setInt32(MENU_SCREEN, MENU_PAGE_LOAD, true);
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const now = menuHeap();
      if (!now) return false;
      if (now[MENU_WANT_LOAD] === 1) return true;
      if (armedBefore === 0 && now[MENU_LOAD_ARMED] === 1) return true;
    }
    return false;
  }

  function ccallSlot(name, slot) {
    const M = window.Module;
    if (!M) return 0;
    try {
      if (typeof M.ccall === "function") {
        return M.ccall(name, "number", ["number"], [slot]) | 0;
      }
      const fn = M["_" + name];
      if (typeof fn === "function") return fn(slot) | 0;
    } catch (_) {}
    return 0;
  }

  async function saveRealSlot(reqSlot, mode) {
    if (window.__pixrSaveBusy) return;
    window.__pixrSaveBusy = true;
    const slot = Math.max(1, Math.min(8, Number(reqSlot) || 1));
    const path = savePathFor(slot);
    const asQuick = mode === "quick" || mode === "state" || mode === "quick-dump";
    const dumpOnly = mode === "dump";
    let ok = false;
    let reason = "";
    let backup = null;
    try {
      const FS = window.Module && window.Module.FS;
      if (!FS) return;
      if (dumpOnly) {
        await syncFs();
        const bytes = readSaveBytes(path);
        ok = !!(bytes && bytes.length >= 1000);
        if (ok) {
          const copy = new Uint8Array(bytes);
          post({
            event: "pixr-save",
            gameId: "gta3",
            slot,
            stateSlot: window.__pixrStateSlot || slot,
            kind: "manual",
            payload: copy,
            name: `GTA3sf${slot}.b`,
          }, [copy.buffer]);
        }
        return;
      }
      backup = readSaveBytes(path);
      try { window.__pixrMenuOpen = false; } catch (_) {}
      try { window.Module.resumeMainLoop && window.Module.resumeMainLoop(); } catch (_) {}
      await new Promise((r) => setTimeout(r, 40));
      // pixr_save_slot(int slot1) in Frontend.cpp is 1-based (1..8) and checks FindPlayerPed() itself.
      const wrote = !!ccallSlot("pixr_save_slot", slot);
      if (!wrote) {
        reason = "nosave";
        ok = false;
        return;
      }
      let finalBytes = null;
      for (let i = 0; i < 20; i++) {
        finalBytes = readSaveBytes(path);
        if (finalBytes && finalBytes.length >= 1000) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      ok = wrote && !!(finalBytes && finalBytes.length >= 1000);
      if (ok) {
        await syncFs();
        finalBytes = readSaveBytes(path) || finalBytes;
        if (finalBytes && finalBytes.length >= 1000) {
          const copy = new Uint8Array(finalBytes);
          post({
            event: "pixr-save",
            gameId: "gta3",
            slot,
            stateSlot: window.__pixrStateSlot || slot,
            kind: asQuick ? "state" : "manual",
            payload: copy,
            name: `GTA3sf${slot}.b`,
            quick: asQuick,
          }, [copy.buffer]);
          ok = true;
        }
      }
      if (asQuick) {
        if (backup && backup.length) writeSaveBytes(backup, path);
        else {
          try { FS.unlink(path); } catch (_) {}
        }
        await syncFs();
      }
      post({ event: "pixr-slots", slots: listSlotInfo() });
    } catch (_) {
      ok = false;
      if (asQuick && backup && backup.length) {
        try { writeSaveBytes(backup, path); } catch (_) {}
      }
    } finally {
      window.__pixrSaveBusy = false;
      post({ event: "pixr-saved", ok, slot, quick: asQuick, reason });
    }
  }

  async function restoreSaveFile(d) {
    try {
      const FS = window.Module?.FS;
      if (!FS || !d?.payload) {
        post({ event: "pixr-restored", ok: false });
        return;
      }
      const slot = Math.max(1, Math.min(8, Number(d.slot) || slotFromName(d.name) || 1));
      const name = `GTA3sf${slot}.b`;
      const path = savePathFor(slot);
      const raw = d.payload instanceof Uint8Array ? d.payload : new Uint8Array(d.payload);
      const u8 = new Uint8Array(raw.byteLength);
      u8.set(raw);
      const kind = (d.quick || d.kind === "state") ? "state" : "game";
      if (u8.byteLength < 1000) {
        post({ event: "pixr-restored", ok: false, slot, name, loaded: false, kind });
        return;
      }
      const autoLoad = !!(d.autoLoad || d.quick || d.kind === "state");
      const asQuick = kind === "state";
      try { FS.mkdir("/saves"); } catch (_) {}
      const prior = asQuick ? readSaveBytes(path) : null;
      FS.writeFile(path, u8);
      await syncFs();
      let loaded = false;
      if (autoLoad) {
        try { window.__pixrMenuOpen = false; } catch (_) {}
        try { window.Module.resumeMainLoop && window.Module.resumeMainLoop(); } catch (_) {}
        await new Promise((r) => setTimeout(r, 120));
        // pixr_load_slot(int slot1) in Frontend.cpp is 1-based (1..8). Fall back to
        // poking the menu screen only if the export is absent or returns 0.
        loaded = !!ccallSlot("pixr_load_slot", slot);
        if (!loaded) loaded = await requestMenuLoad(slot - 1);
        if (asQuick && prior && prior.length >= 1000) {
          setTimeout(() => {
            try {
              writeSaveBytes(prior, path);
              syncFs().catch(() => {});
            } catch (_) {}
          }, loaded ? 3200 : 800);
        } else if (asQuick && (!prior || prior.length < 1000)) {
          setTimeout(() => {
            try { FS.unlink(path); } catch (_) {}
            syncFs().catch(() => {});
          }, loaded ? 3200 : 800);
        }
      }
      post({ event: "pixr-restored", ok: true, slot, name, loaded, autoLoad, kind });
      post({ event: "pixr-slots", slots: listSlotInfo() });
    } catch (_) {
      post({ event: "pixr-restored", ok: false });
    }
  }

  window.addEventListener("message", (ev) => {
    const d = ev.data;
    if (!d || typeof d !== "object") return;
    if (window.PIXR_CHEATS && window.PIXR_CHEATS.routeMessage(d)) return;
    if (d.event === "pixr-cheat") {
      const codes = Array.isArray(d.codes) ? d.codes : d.code ? [d.code] : [];
      for (const code of codes) typeCode(code);
    } else if (d.event === "pixr-key" && d.type && d.code) {
      dispatchKey(d.type, d.key || "", d.code, d.keyCode || 0);
    } else if (d.event === "pixr-overlay") {
      window.__pixrMenuOpen = !!d.open;
      if (d.open) {
        releasePad();
        setPadMouseGrab(false);
        try { document.exitPointerLock?.(); } catch (_) {}
        try {
          const canvas = document.getElementById("canvas");
          if (canvas) canvas.style.cursor = "auto";
          document.documentElement.style.cursor = "auto";
          if (document.body) document.body.style.cursor = "auto";
        } catch (_) {}
      } else {
        try {
          const canvas = document.getElementById("canvas");
          if (canvas) canvas.style.cursor = "";
          document.documentElement.style.cursor = "";
          if (document.body) document.body.style.cursor = "";
        } catch (_) {}
      }
    } else if (d.event === "pixr-release-all") {
      releasePad();
    } else if (d.event === "pixr-request-save") {
      if (d.stateSlot) window.__pixrStateSlot = Number(d.stateSlot) || 1;
      saveRealSlot(d.slot, d.kind);
    } else if (d.event === "pixr-list-slots" || d.event === "pixr-dump-slots") {
      (async () => {
        try {
          if (d.event === "pixr-dump-slots") {
            await syncFs();
            const seen = new Set();
            for (const info of listSlotInfo()) {
              if (!info.slot || seen.has(info.slot)) continue;
              seen.add(info.slot);
              await saveRealSlot(info.slot, "dump");
            }
          }
        } catch (_) {}
        post({ event: "pixr-slots", slots: listSlotInfo() });
      })();
    } else if (d.event === "pixr-restore-save") {
      restoreSaveFile(d);
    } else if (d.event === "pixr-clear-slot") {
      try {
        const FS = window.Module?.FS;
        const slot = Math.max(1, Math.min(8, Number(d.slot) || 1));
        const name = d.name || `GTA3sf${slot}.b`;
        if (FS) {
          for (const root of SAVE_ROOTS) {
            try { FS.unlink(root + "/" + name); } catch (_) {}
          }
          syncFs().then(() => post({ event: "pixr-slots", slots: listSlotInfo() }));
        }
      } catch (_) {}
    }
  });

  /* Same rules as Vice City: the OS cursor stays hidden, Tab opens the
   * PIXR menu, the left stick turns the player with the camera behind,
   * and the right stick is a mouse delta (never a first-person look). */
  const nativeGetGamepads = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : () => [];
  const pcKeys = !/[?&]touch=1(?:&|$)/.test(location.search)
    && !(window.matchMedia && window.matchMedia("(pointer: coarse)").matches)
    && !/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  function engineMenuUp() {
    try {
      const b = document.body && document.body.dataset;
      if (b && (b.stateMenu === "1" || b.stateCutscene === "1")) return true;
    } catch (_) {}
    return false;
  }

  function cheatMenuOpen() {
    return !!(window.PIXR_CHEATS && window.PIXR_CHEATS.isOpen());
  }

  const PED_VPTR = 165008;
  const SPAWN_ID = 360640;
  let pedCache = 0;
  const sustainOn = { god: false };

  function cheatMemory() {
    const raw = window.__pixrWasmRaw;
    const wrapped = window.__pixrWasm;
    const mem = (raw && raw.gh) || (wrapped && wrapped.gh);
    return mem && mem.buffer ? mem : null;
  }

  function cheatTable() {
    const raw = window.__pixrWasmRaw;
    const wrapped = window.__pixrWasm;
    const table = (raw && raw.ih) || (wrapped && wrapped.ih);
    return table && typeof table.get === "function" ? table : null;
  }

  function giveWeaponFn() {
    const wrapped = window.__pixrWasm;
    const raw = window.__pixrWasmRaw;
    if (wrapped && typeof wrapped.pixr_give === "function") return wrapped.pixr_give;
    if (raw && typeof raw.pixr_give === "function") return raw.pixr_give;
    return null;
  }

  function pedAlive(addr, mem, u32, f32) {
    if (!addr || (addr & 3) || addr + 720 >= mem.buffer.byteLength) return false;
    if ((u32[addr >> 2] >>> 0) !== PED_VPTR) return false;
    const health = f32[(addr + 704) >> 2];
    return health >= 0 && health <= 1000;
  }

  function findPed() {
    const mem = cheatMemory();
    if (!mem) return 0;
    const u32 = new Uint32Array(mem.buffer);
    const f32 = new Float32Array(mem.buffer);
    if (pedAlive(pedCache, mem, u32, f32)) return pedCache;
    pedCache = 0;
    let found = 0;
    for (let i = 0; i < u32.length; i++) {
      if ((u32[i] >>> 0) !== PED_VPTR) continue;
      const addr = i << 2;
      if (!pedAlive(addr, mem, u32, f32)) continue;
      found = addr;
      const health = f32[(addr + 704) >> 2];
      if (health > 0 && health <= 200) break;
    }
    pedCache = found;
    return found;
  }

  /* The old main-loop queue (Module.preMainLoop) is never called by this build, so rows
     reported success while nothing ran. JS runs between frames: call the game directly. */
  function queueCheat(fn) {
    try { fn(); } catch (e) { console.warn("[cheats]", e); }
  }

  function applyCheat(item, wasOn) {
    if (!cheatMemory() || !cheatTable()) return { ok: false, error: "engine" };
    const ped = findPed();
    if (!ped) return { ok: false, error: "notrunning" };
    if (item.sustain === "god") {
      const on = !wasOn;
      sustainOn.god = on;
      if (on) {
        const f32 = new Float32Array(cheatMemory().buffer);
        f32[(ped + 704) >> 2] = 100;
        const armour = f32[(ped + 708) >> 2];
        if (armour >= 0 && armour <= 1000) f32[(ped + 708) >> 2] = 100;
      }
      return { ok: true, on: on };
    }
    if (item.weapon) {
      if (!giveWeaponFn()) return { ok: false, error: "engine" };
      const type = item.weapon | 0;
      const ammo = item.ammo | 0;
      queueCheat(() => {
        try {
          const who = findPed();
          const give = giveWeaponFn();
          if (who && give) give(who, type, ammo);
        } catch (e) {
          console.warn("[cheats]", e);
        }
      });
      return { ok: true };
    }
    if (item.model) {
      const model = item.model | 0;
      queueCheat(() => {
        try {
          const mem = cheatMemory();
          const table = cheatTable();
          if (!mem || !table) return;
          new Uint32Array(mem.buffer)[SPAWN_ID >> 2] = model;
          table.get(199)();
        } catch (e) {
          console.warn("[cheats]", e);
        }
      });
      return { ok: true };
    }
    if (item.fn) {
      const idx = item.fn | 0;
      const times = item.times || 1;
      queueCheat(() => {
        try {
          const table = cheatTable();
          if (!table) return;
          const fn = table.get(idx);
          for (let n = 0; n < times; n++) fn();
        } catch (e) {
          console.warn("[cheats]", e);
        }
      });
      if (item.toggle) return { ok: true, on: !wasOn };
      return { ok: true };
    }
    return { ok: false, error: "engine" };
  }

  setInterval(() => {
    if (!sustainOn.god) return;
    const ped = findPed();
    const mem = cheatMemory();
    if (!ped || !mem) return;
    const f32 = new Float32Array(mem.buffer);
    const health = f32[(ped + 704) >> 2];
    if (!(health >= 0 && health <= 1000)) return;
    f32[(ped + 704) >> 2] = 100;
    const armour = f32[(ped + 708) >> 2];
    if (armour >= 0 && armour <= 1000) f32[(ped + 708) >> 2] = 100;
  }, 200);

  function releaseHeldKeys() {
    const keys = [
      ["KeyW", "w", 87], ["KeyA", "a", 65], ["KeyS", "s", 83], ["KeyD", "d", 68],
      ["Space", " ", 32], ["ShiftLeft", "Shift", 16], ["ControlLeft", "Control", 17],
      ["ArrowUp", "ArrowUp", 38], ["ArrowDown", "ArrowDown", 40],
      ["ArrowLeft", "ArrowLeft", 37], ["ArrowRight", "ArrowRight", 39],
    ];
    for (const [code, key, keyCode] of keys) dispatchKey("keyup", key, code, keyCode);
  }

  function installCheatMenu() {
    const C = window.PIXR_CHEATS;
    if (!C || C.__pixrGta3) return;
    C.__pixrGta3 = true;
    C.init({
      items: window.PIXR_CHEATS_GTA3 || [],
      apply: applyCheat,
      requestClose: () => C.close(),
      onToggle: (open) => {
        post({ event: "pixr-cheats-state", open: !!open });
        if (open) {
          releasePad();
          releaseHeldKeys();
          unlockCursor();
        } else if (!window.__pixrMenuOpen) {
          try {
            const canvas = document.getElementById("canvas");
            if (canvas) canvas.style.cursor = "";
            document.documentElement.style.cursor = "";
            if (document.body) document.body.style.cursor = "";
          } catch (_) {}
        }
      },
      onMenu: () => post({ event: "pixr-menu" }),
    });
  }

  function unlockCursor() {
    try { document.exitPointerLock(); } catch (_) {}
    try {
      const canvas = document.getElementById("canvas");
      if (canvas) canvas.style.cursor = "auto";
      document.documentElement.style.cursor = "auto";
      if (document.body) document.body.style.cursor = "auto";
    } catch (_) {}
  }

  function lockCursor() {
    // Never lock on the frontend / pause menu — that freezes the menu cursor.
    if (window.__pixrMenuOpen || cheatMenuOpen() || !window.__pixrInGame || engineMenuUp()) {
      unlockCursor();
      return;
    }
    const canvas = document.getElementById("canvas");
    if (!canvas) return;
    try { canvas.style.cursor = "none"; } catch (_) {}
    try {
      const pending = canvas.requestPointerLock();
      if (pending && typeof pending.catch === "function") pending.catch(() => {});
    } catch (_) {}
  }

  let nativeLockGet = null;
  function ensurePadMouseGrab() {
    if (nativeLockGet) return;
    try {
      const desc = Object.getOwnPropertyDescriptor(Document.prototype, "pointerLockElement");
      if (!desc || typeof desc.get !== "function") return;
      nativeLockGet = desc.get;
      Object.defineProperty(document, "pointerLockElement", {
        configurable: true,
        get() {
          if (window.__pixrPadMouseGrab && !window.__pixrMenuOpen && !cheatMenuOpen()) {
            const canvas = document.getElementById("canvas");
            if (canvas) return canvas;
          }
          return nativeLockGet.call(document);
        },
      });
    } catch (_) {}
  }
  function setPadMouseGrab(on) {
    ensurePadMouseGrab();
    const next = !!on && !window.__pixrMenuOpen && !cheatMenuOpen();
    if (!!window.__pixrPadMouseGrab === next) return;
    window.__pixrPadMouseGrab = next;
    try { document.dispatchEvent(new Event("pointerlockchange")); } catch (_) {}
  }

  const nativeLock = Element.prototype.requestPointerLock;
  Element.prototype.requestPointerLock = function (...args) {
    if (window.__pixrMenuOpen || cheatMenuOpen() || engineMenuUp() || !window.__pixrInGame) {
      return Promise.reject(new DOMException("PIXR menu", "InvalidStateError"));
    }
    return nativeLock.apply(this, args);
  };
  window.addEventListener("pointerdown", () => lockCursor(), true);
  document.addEventListener("pointerlockchange", () => {
    if (window.__pixrMenuOpen || cheatMenuOpen() || engineMenuUp() || !window.__pixrInGame) {
      unlockCursor();
    }
  });
  // If the engine drops out of gameplay (frontend / pause), free the cursor.
  setInterval(() => {
    if (!window.__pixrInGame || engineMenuUp() || window.__pixrMenuOpen || cheatMenuOpen()) {
      if (document.pointerLockElement) unlockCursor();
    }
  }, 250);

  for (const type of ["keydown", "keyup", "mousedown", "mouseup", "mousemove", "wheel", "contextmenu", "pointerdown", "pointermove"]) {
    window.addEventListener(type, (e) => {
      if (window.PIXR_CHEATS && window.PIXR_CHEATS.routeDom(e, type)) return;
      if (!window.__pixrMenuOpen) return;
      const tab = e.key === "Tab" || e.code === "Tab";
      if (type === "keydown" && tab && !e.repeat) {
        e.preventDefault();
        e.stopImmediatePropagation();
        post({ event: "pixr-menu" });
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
  }
  if (pcKeys) {
    window.addEventListener("keydown", (e) => {
      if (window.__pixrMenuOpen || cheatMenuOpen()) return;
      if ((e.key !== "Tab" && e.code !== "Tab") || e.repeat) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setPadMouseGrab(false);
      try { document.exitPointerLock(); } catch (_) {}
      post({ event: "pixr-menu" });
    }, true);
  }

  function readPads() {
    if (typeof window.__pixrReadPads === "function") {
      try { return window.__pixrReadPads() || []; } catch (_) { return []; }
    }
    try { return nativeGetGamepads() || []; } catch (_) { return []; }
  }
  function physicalPad() {
    try {
      const list = readPads();
      for (let i = 0; i < list.length; i++) {
        const g = list[i];
        if (g && g.connected && !g.emulation) return g;
      }
    } catch (_) {}
    return null;
  }
  function onFoot() {
    if (window.__pixrMenuOpen || cheatMenuOpen() || !window.__pixrInGame) return false;
    const b = document.body.dataset;
    if (b.stateCutscene === "1" || b.stateCar === "1") return false;
    return true;
  }
  function stickAxis(v) {
    const dead = 0.18;
    const n = Number(v) || 0;
    if (Math.abs(n) < dead) return 0;
    return Math.sign(n) * (Math.abs(n) - dead) / (1 - dead);
  }

  function wrappedGetGamepads() {
    const list = readPads();
    const real = physicalPad();
    const foot = !!(real && onFoot());
    return Array.from(list, (g) => {
      if (!g) return g;
      const axes = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        const v = Number(g.axes && g.axes[i]);
        axes[i] = Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
      }
      const mine = !!(real && !g.emulation && g.index === real.index);
      if (foot && mine) {
        const lookX = stickAxis(axes[2]);
        const lookY = stickAxis(axes[3]);
        const moveX = stickAxis(axes[0]);
        const moveY = stickAxis(axes[1]);
        const looking = Math.hypot(lookX, lookY) > 0;
        const moving = Math.hypot(moveX, moveY) > 0;
        window.__pixrLookStick = { x: axes[2], y: axes[3], t: performance.now() };
        axes[2] = 0;
        axes[3] = 0;
        if (moving && !looking) {
          const mag = Math.min(1, Math.hypot(moveX, moveY));
          const ang = Math.atan2(moveX, -moveY);
          let fwd = Math.cos(ang) * mag;
          if (Math.abs(ang) > 0.35 && fwd > -0.2) fwd = Math.max(fwd, mag * 0.55);
          axes[0] = 0;
          axes[1] = -fwd;
          window.__pixrTurnStick = { x: ang, t: performance.now() };
        } else {
          window.__pixrTurnStick = { x: 0, t: 0 };
        }
      }
      const buttons = new Array(17);
      for (let i = 0; i < 17; i++) {
        const b = g.buttons && g.buttons[i];
        buttons[i] = b
          ? { pressed: !!b.pressed, touched: !!b.touched, value: Number(b.value) || 0 }
          : { pressed: false, touched: false, value: 0 };
      }
      return {
        id: g.id,
        index: g.index,
        connected: g.connected !== false,
        mapping: "standard",
        timestamp: performance.now(),
        axes,
        buttons,
        hapticActuators: [],
        vibrationActuator: null,
        emulation: g.emulation,
      };
    });
  }
  try {
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: wrappedGetGamepads,
    });
  } catch (_) {}

  function sendMouse(dx, dy) {
    if (!dx && !dy) return;
    setPadMouseGrab(true);
    const canvas = document.getElementById("canvas");
    if (!canvas) return;
    let ev;
    try {
      ev = new MouseEvent("mousemove", {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: (window.innerWidth / 2) | 0,
        clientY: (window.innerHeight / 2) | 0,
        movementX: dx,
        movementY: dy,
      });
    } catch (_) {
      return;
    }
    if (ev.movementX !== dx || ev.movementY !== dy) {
      try {
        Object.defineProperty(ev, "movementX", { configurable: true, get: () => dx });
        Object.defineProperty(ev, "movementY", { configurable: true, get: () => dy });
      } catch (_) {}
    }
    canvas.dispatchEvent(ev);
    try { window.dispatchEvent(ev); } catch (_) {}
  }

  /* Phone look trackpad lives in pointer.js (right half, VC-style).
   * Physical pad right stick still nudges look via sendMouse below. */

  function padFrame() {
    const real = physicalPad();
    const foot = !!(real && onFoot());
    if (!foot || window.__pixrMenuOpen || cheatMenuOpen()) {
      setPadMouseGrab(false);
      requestAnimationFrame(padFrame);
      return;
    }
    let dx = 0;
    let dy = 0;
    const look = window.__pixrLookStick;
    if (look && performance.now() - look.t < 100) {
      dx += Math.round(stickAxis(look.x) * 14);
      dy += Math.round(stickAxis(look.y) * 10);
    }
    const turn = window.__pixrTurnStick;
    if (turn && performance.now() - turn.t < 100) dx += Math.round(turn.x * 8);
    if (dx || dy) sendMouse(dx, dy);
    else setPadMouseGrab(false);
    requestAnimationFrame(padFrame);
  }
  requestAnimationFrame(padFrame);
  installCheatMenu();
})();
