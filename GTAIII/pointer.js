/* Pointer in the same box as the picture.
 * devicePixelRatio stays 1 so the canvas buffer is not a second, larger space.
 * Fractions are of the canvas element the player actually sees.
 *
 * Camera look matches Pixr Vice City:
 *  - Desktop: pointer-lock / trackpad deltas → __pixrLookDX/DY (WASM mouse orbit)
 *  - Phone: right half of the screen is a trackpad; left stick never orbits;
 *    finger look never becomes a click (kick / fire). */
(function () {
  try { window.__pixrRealDpr = window.devicePixelRatio || 1; } catch (_) { window.__pixrRealDpr = 1; }
  try {
    Object.defineProperty(window, "devicePixelRatio", {
      configurable: true,
      get: function () { return 1; },
    });
  } catch (_) {}

  window.__pixrMouseX = 0;
  window.__pixrMouseY = 0;
  window.__pixrMouseSeen = 0;
  window.__pixrLookDX = 0;
  window.__pixrLookDY = 0;
  window.__pixrInGame = false;
  window.__pixrFingerLooking = false;
  /* Bitmask: 1=LMB, 2=RMB, 4=MMB — GLFW misses trackpad clicks in the iframe. */
  window.__pixrMouseButtons = 0;

  var touchMode = /[?&]touch=1(?:&|$)/.test(location.search)
    || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches)
    || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
  var lastTouch = null;
  var swallowMouseUntil = 0;
  var lookTouch = null;

  function onPad(e) {
    var t = e && e.target;
    return !!(t && t.closest && t.closest("#touch-move, #move, .touch-control, #look, button, a, input"));
  }

  function menuOrCut() {
    var b = document.body && document.body.dataset;
    return !!(window.__pixrMenuOpen
      || (b && (b.stateMenu === "1" || b.stateCutscene === "1")));
  }

  function playingOnFoot() {
    var b = document.body && document.body.dataset;
    if (!b) return !window.__pixrMenuOpen;
    return !window.__pixrMenuOpen
      && b.stateMenu !== "1"
      && b.stateCutscene !== "1"
      && b.stateCar !== "1"
      && b.stateBike !== "1"
      && b.stateScopeMode !== "1"
      && b.stateScopeGun !== "1";
  }

  /** Same entry as VC's __pixrLookMouse — pixel deltas into the WASM mouse orbit. */
  window.__pixrLookMouse = function (dx, dy) {
    window.__pixrLookDX = (window.__pixrLookDX | 0) + (Number(dx) || 0);
    window.__pixrLookDY = (window.__pixrLookDY | 0) + (Number(dy) || 0);
  };

  /* DOM buttons: 0 left, 1 middle, 2 right. The engine (Pad.cpp) reads the mask as
     1 = LMB, 2 = RMB, 4 = MMB, so right click is 2 and middle click is 4. */
  function buttonBit(button) {
    if (button === 0) return 1;
    if (button === 2) return 2;
    if (button === 1) return 4;
    if (button === 3) return 8;
    if (button === 4) return 16;
    return 0;
  }
  function setButton(e, down) {
    if (onPad(e)) return;
    /* Touch look must never punch / fire (VC swallowMouse). */
    if (e.pointerType === "touch" || e.pointerType === "pen") return;
    if (window.__pixrFingerLooking || performance.now() < swallowMouseUntil) return;
    var bit = buttonBit(e.button);
    if (!bit) return;
    if (down) window.__pixrMouseButtons |= bit;
    else window.__pixrMouseButtons &= ~bit;
  }
  window.addEventListener("pointerdown", function (e) { setButton(e, true); }, true);
  window.addEventListener("pointerup", function (e) { setButton(e, false); }, true);
  window.addEventListener("pointercancel", function (e) { setButton(e, false); }, true);
  window.addEventListener("blur", function () { window.__pixrMouseButtons = 0; });

  function place(e, fromMove) {
    if (!e || window.__pixrMenuOpen) return;
    if (window.__pixrFingerLooking || lookTouch) return;
    var locked = document.pointerLockElement;
    if (locked) {
      if (fromMove && window.__pixrInGame && !onPad(e) && !menuOrCut()) {
        window.__pixrLookMouse(e.movementX || 0, e.movementY || 0);
      }
      return;
    }
    var canvas = document.getElementById("canvas");
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    if (!(rect.width > 1) || !(rect.height > 1)) return;
    var x = (e.clientX - rect.left) / rect.width;
    var y = (e.clientY - rect.top) / rect.height;
    if (x < 0) x = 0;
    else if (x > 1) x = 1;
    if (y < 0) y = 0;
    else if (y > 1) y = 1;
    window.__pixrMouseX = x;
    window.__pixrMouseY = y;
    window.__pixrMouseSeen = 1;
    /* Desktop only: free mouse move can orbit. On phones, look is the right-half trackpad. */
    if (!touchMode && fromMove && window.__pixrInGame && !onPad(e) && !menuOrCut()) {
      window.__pixrLookMouse(e.movementX || 0, e.movementY || 0);
    } else if (!fromMove) {
      lastTouch = { x: e.clientX, y: e.clientY };
    }
  }

  if (window.PointerEvent) {
    window.addEventListener("pointermove", function (e) { place(e, true); }, true);
    window.addEventListener("pointerdown", function (e) { place(e, false); }, true);
  } else {
    window.addEventListener("mousemove", function (e) { place(e, true); }, true);
    window.addEventListener("mousedown", function (e) { place(e, false); }, true);
  }

  /* Desktop: grab cursor only while actually playing (not frontend / pause). */
  window.addEventListener("pointerdown", function (e) {
    if (touchMode) return;
    if (onPad(e)) return;
    if (!window.__pixrInGame || window.__pixrMenuOpen || menuOrCut()) return;
    var canvas = document.getElementById("canvas");
    if (!canvas || document.pointerLockElement) return;
    try {
      var pending = canvas.requestPointerLock();
      if (pending && typeof pending.catch === "function") pending.catch(function () {});
    } catch (_) {}
  }, true);

  /* —— Mobile: right half = VC trackpad —— */
  function rightLookTouch(target, x) {
    if (!touchMode) return false;
    if (!(x > (window.innerWidth || 0) * 0.5)) return false;
    if (target && target.closest && target.closest(".touch-control, #touch-move, #move, #look, button, a, input")) return false;
    return playingOnFoot();
  }

  function swallowMouse(e) {
    if (!lookTouch && !window.__pixrFingerLooking && performance.now() > swallowMouseUntil) return;
    try { e.preventDefault(); } catch (_) {}
    try { e.stopImmediatePropagation(); } catch (_) {}
  }
  window.addEventListener("mousedown", swallowMouse, true);
  window.addEventListener("mouseup", swallowMouse, true);
  window.addEventListener("click", swallowMouse, true);
  window.addEventListener("auxclick", swallowMouse, true);
  window.addEventListener("contextmenu", swallowMouse, true);

  window.addEventListener("touchstart", function (e) {
    if (lookTouch) return;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (!rightLookTouch(e.target, t.clientX)) continue;
      lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
      window.__pixrFingerLooking = true;
      swallowMouseUntil = performance.now() + 700;
      try { e.preventDefault(); } catch (_) {}
      try { e.stopImmediatePropagation(); } catch (_) {}
      return;
    }
  }, { capture: true, passive: false });

  window.addEventListener("touchmove", function (e) {
    if (!lookTouch) return;
    var t = null;
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouch.id) t = e.changedTouches[i];
    }
    if (!t) return;
    var dx = t.clientX - lookTouch.x;
    var dy = t.clientY - lookTouch.y;
    lookTouch.x = t.clientX;
    lookTouch.y = t.clientY;
    swallowMouseUntil = performance.now() + 400;
    try { e.preventDefault(); } catch (_) {}
    try { e.stopImmediatePropagation(); } catch (_) {}
    if (dx || dy) window.__pixrLookMouse(dx, dy);
  }, { capture: true, passive: false });

  function endLookTouch(e) {
    if (!lookTouch) return;
    var t = null;
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouch.id) t = e.changedTouches[i];
    }
    if (!t) return;
    lookTouch = null;
    window.__pixrFingerLooking = false;
    swallowMouseUntil = performance.now() + 450;
    try { e.preventDefault(); } catch (_) {}
    try { e.stopImmediatePropagation(); } catch (_) {}
  }
  window.addEventListener("touchend", endLookTouch, { capture: true, passive: false });
  window.addEventListener("touchcancel", endLookTouch, { capture: true, passive: false });
})();
