/*
 * PIXR GTA: controller layer for engine pages (San Andreas PS2, GTA III) in browsers that are NOT
 * Chromium (Firefox, Zen, LibreWolf, Safari...).
 *
 * Chrome / Edge / Brave / Chromebook list almost every pad as a "standard" controller, so the
 * engines read it directly. Firefox does not: it lists a pad only after a first button press,
 * often with an empty mapping and its own raw layout, and it can send the connect event only to
 * some windows. So here, on those browsers only, PixrPad (padcore.js) normalises every pad to the
 * Standard layout and presents ONE clean controller through navigator.getGamepads, then the
 * engine is told with a real "gamepadconnected" event (engines that only start polling on that
 * event, like San Andreas, would otherwise never see the pad).
 *
 * Nothing for the player to do: press any button on the pad once, as every browser asks.
 * Load AFTER padcore.js and BEFORE the engine scripts.
 */
(function () {
  "use strict";
  var P = window.PixrPad;
  if (!P || !P.supported || P.FAMILY === "cr") return;
  try { P.installShim(); } catch (e) { return; }
  window.__pixrEnginePad = true;

  function post(d) {
    try { if (window.parent && window.parent !== window) window.parent.postMessage(d, "*"); } catch (_) {}
  }
  function virtualPad() {
    try {
      var list = navigator.getGamepads ? navigator.getGamepads() : [];
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].connected) return list[i];
    } catch (_) {}
    return null;
  }

  var had = null;
  var active = false;
  function sync() {
    var gp = virtualPad();
    if (gp && !had) {
      had = gp;
      var ev = new Event("gamepadconnected");
      try { ev.gamepad = gp; } catch (_) {}
      window.dispatchEvent(ev);
    } else if (!gp && had) {
      var off = new Event("gamepaddisconnected");
      try { off.gamepad = had; } catch (_) {}
      had = null;
      window.dispatchEvent(off);
    }
    var snaps = P.last();
    var on = !!(P.getPrefs().enabled && snaps.length);
    if (on !== active) {
      active = on;
      post({
        event: "pixr-pad",
        type: on ? "active" : "inactive",
        pads: snaps.map(function (s) { return { model: s.info.model, brand: s.info.brand, layout: s.layout.name, source: s.layout.source }; }),
      });
    }
  }
  P.on("connect", function (info) {
    post({ event: "pixr-pad", type: "connected", model: info.model, brand: info.brand, maker: info.maker, key: info.key });
    sync();
  });
  P.on("disconnect", function (info) {
    post({ event: "pixr-pad", type: "disconnected", model: info.model, brand: info.brand });
    sync();
  });
  setInterval(sync, 250);

  window.addEventListener("message", function (ev) {
    var d = ev.data;
    if (!d || typeof d !== "object") return;
    if (d.event === "pixr-pad-prefs") { try { P.setPrefs(d.prefs || {}); } catch (_) {} sync(); }
    if (d.event === "pixr-pad-suspend") { try { P.suspend(!!d.on); } catch (_) {} }
  });
})();
