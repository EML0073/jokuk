/* PIXR · GTA III — default control bindings, mouse included.
 *
 * Why this exists: re3 writes /gamefiles/re3.ini from the keyboard defaults
 * before the mouse defaults are set (FrontEndMenuManager.LoadSettings runs
 * before InitDefaultControlConfigMouse). When the engine later reloads that
 * file (glfw.cpp LoadINIControllerSettings), every action listed in it is
 * cleared first, so the mouse defaults vanish: no LMB fire, no RMB lock-on.
 *
 * Fix without touching the wasm: seed re3.ini with the same bindings the
 * engine would use, mouse entries included, before main() reads it.
 * Called from index.html onRuntimeInitialized (game.data is mounted there).
 */
(function () {
  "use strict";

  var RE3_INI_BINDINGS = {
    CAMERA_CHANGE_VIEW_ALL_SITUATIONS: "kbd:HOME,2ndKbd:C",
    GO_BACK: "kbd:DOWN,2ndKbd:S",
    GO_FORWARD: "kbd:UP,2ndKbd:W",
    GO_LEFT: "kbd:LEFT,2ndKbd:A",
    GO_RIGHT: "kbd:RIGHT,2ndKbd:D",
    NETWORK_TALK: "",
    PED_1RST_PERSON_LOOK_DOWN: "kbd:PAD5",
    PED_1RST_PERSON_LOOK_LEFT: "kbd:PADLEFT",
    PED_1RST_PERSON_LOOK_RIGHT: "kbd:PADRIGHT",
    PED_1RST_PERSON_LOOK_UP: "kbd:PADUP",
    PED_CENTER_CAMERA_BEHIND_PLAYER: "kbd:#",
    PED_CYCLE_TARGET_LEFT: "kbd:[",
    PED_CYCLE_TARGET_RIGHT: "2ndKbd:]",
    PED_CYCLE_WEAPON_LEFT: "kbd:PADDEL,mouse:WHLUP",
    PED_CYCLE_WEAPON_RIGHT: "2ndKbd:PADENTER,mouse:WHLDOWN",
    PED_FIREWEAPON: "kbd:PADINS,2ndKbd:LCTRL,mouse:LEFT",
    PED_JUMPING: "kbd:RCTRL,2ndKbd:SPC",
    PED_LOCK_TARGET: "kbd:DEL,mouse:RIGHT",
    PED_LOOKBEHIND: "kbd:PADEND,2ndKbd:CAPSLK,mouse:MIDDLE",
    PED_SNIPER_ZOOM_IN: "kbd:PGUP,2ndKbd:Z",
    PED_SNIPER_ZOOM_OUT: "kbd:PGDN,2ndKbd:X",
    PED_SPRINT: "2ndKbd:LSHIFT,kbd:RSHIFT",
    SHOW_MOUSE_POINTER_TOGGLE: "",
    SWITCH_DEBUG_CAM_ON: "",
    TAKE_SCREEN_SHOT: "",
    TOGGLE_DPAD: "",
    TOGGLE_SUBMISSIONS: "kbd:PLUS,2ndKbd:CAPSLK",
    VEHICLE_ACCELERATE: "kbd:UP,2ndKbd:W",
    VEHICLE_BRAKE: "kbd:DOWN,2ndKbd:S",
    VEHICLE_CHANGE_RADIO_STATION: "kbd:INS,2ndKbd:R,mouse:WHLUP",
    VEHICLE_ENTER_EXIT: "kbd:ENTER,2ndKbd:F",
    VEHICLE_FIREWEAPON: "kbd:PADINS,2ndKbd:LCTRL,mouse:LEFT",
    VEHICLE_HANDBRAKE: "kbd:RCTRL,2ndKbd:SPC,mouse:RIGHT",
    VEHICLE_HORN: "2ndKbd:LSHIFT,kbd:RSHIFT",
    VEHICLE_LOOKBEHIND: "mouse:MIDDLE",
    VEHICLE_LOOKLEFT: "kbd:PADEND,2ndKbd:Q",
    VEHICLE_LOOKRIGHT: "kbd:PADDOWN,2ndKbd:E",
    VEHICLE_TURRETDOWN: "kbd:PADRIGHT",
    VEHICLE_TURRETLEFT: "kbd:PADLEFT",
    VEHICLE_TURRETRIGHT: "kbd:PAD5",
    VEHICLE_TURRETUP: "kbd:PADPGUP",
    _CONTROLLERACTION_36: ""
  };

  var INI_PATH = "/gamefiles/re3.ini";

  function bindingLine(action) {
    var v = RE3_INI_BINDINGS[action];
    return v ? action + " = " + v : action;
  }

  function fullFile() {
    var lines = ["[Controller]", "PadButtonsInited = 0", "", "[Bindings]"];
    Object.keys(RE3_INI_BINDINGS).sort().forEach(function (action) {
      lines.push(bindingLine(action));
    });
    return lines.join("\n") + "\n";
  }

  /* Returns true when a file was written. Never overwrites a file that
     already has mouse bindings. Patches only the binding lines when the file
     exists without them, so other settings are kept. */
  window.PIXR_seedRe3Ini = function (FS) {
    try {
      var text = null;
      try { text = FS.readFile(INI_PATH, { encoding: "utf8" }); } catch (_) { text = null; }

      if (text === null) {
        FS.writeFile(INI_PATH, fullFile());
        return true;
      }
      if (text.indexOf("mouse:") !== -1) return false;

      var lines = text.split("\n");
      var seen = {};
      for (var i = 0; i < lines.length; i++) {
        var m = /^([A-Za-z0-9_]+)\s*(=.*)?$/.exec(lines[i].replace(/\r$/, ""));
        if (!m || !Object.prototype.hasOwnProperty.call(RE3_INI_BINDINGS, m[1])) continue;
        lines[i] = bindingLine(m[1]);
        seen[m[1]] = true;
      }
      var missing = Object.keys(RE3_INI_BINDINGS).filter(function (a) { return !seen[a]; });
      if (missing.length) {
        var at = lines.indexOf("[Bindings]");
        if (at === -1) {
          lines.push("", "[Bindings]");
          at = lines.length - 1;
        }
        var extra = missing.map(bindingLine);
        lines.splice.apply(lines, [at + 1, 0].concat(extra));
      }
      FS.writeFile(INI_PATH, lines.join("\n"));
      return true;
    } catch (e) {
      console.warn("[pixr] re3.ini seed failed", e);
      return false;
    }
  };
})();
