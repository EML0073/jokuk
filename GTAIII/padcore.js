/**
 * PIXR GTA — Controller hub ("driver packs" for browser gamepads)
 * ------------------------------------------------------------------
 * Classic script (no module) so both the play shell and the engine iframe can use it:
 *   window.PixrPad
 *
 * What it does
 *  1. Detects every wired / Bluetooth controller the browser exposes (Gamepad API), and
 *     identifies it (vendor / product / brand / model) from the id string.
 *  2. Normalises ANY controller to the W3C "Standard Gamepad" layout (17 buttons, 4 axes)
 *     using, in priority order:
 *       a. the user's own calibration (wizard in Settings → Controller),
 *       b. the browser's own "standard" mapping when it recognises the pad,
 *       c. PIXR driver packs: known raw layouts per browser family / model,
 *       d. a heuristic guess from the number of buttons and axes.
 *  3. In the engine iframe, installShim() replaces navigator.getGamepads so the game engine
 *     (SDL2/Emscripten, which speaks "Standard Gamepad") sees exactly ONE clean controller,
 *     merged from all physical pads — Xbox, PlayStation, Nintendo, 8BitDo, Logitech, generic HID…
 */
(function (global) {
  "use strict";

  const PREF_KEY = "pixr.gta.pad";
  const MAP_PREFIX = "pixr.gta.pad.map.";
  const DEFAULTS = {
    enabled: true,
    labels: "auto", // auto | xbox | playstation | nintendo — only changes the names shown in the UI
    deadzone: 0.15,
    hideTouch: true, // hide on-screen touch controls while a controller is connected
    swapSticks: false,
    invertLookY: false,
    swapAB: false, // Nintendo-style: use button labels instead of positions
  };

  // Standard Gamepad indices
  const STD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, HOME: 16 };
  const STD_KEYS = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "SELECT", "START", "LS", "RS", "UP", "DOWN", "LEFT", "RIGHT", "HOME"];
  const LABELS = {
    xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L3", "R3", "↑", "↓", "←", "→", "Xbox"],
    playstation: ["✕", "○", "□", "△", "L1", "R1", "L2", "R2", "Share", "Options", "L3", "R3", "↑", "↓", "←", "→", "PS"],
    nintendo: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "−", "+", "L3", "R3", "↑", "↓", "←", "→", "Home"],
    generic: ["1", "2", "3", "4", "L1", "R1", "L2", "R2", "Select", "Start", "L3", "R3", "↑", "↓", "←", "→", "Home"],
  };

  /* ------------------------------------------------------------------ *
   *  Driver pack 1 — vendor / product identification
   * ------------------------------------------------------------------ */
  const VENDORS = {
    "045e": ["xbox", "Microsoft"],
    "054c": ["playstation", "Sony"],
    "057e": ["nintendo", "Nintendo"],
    "18d1": ["stadia", "Google"],
    "28de": ["steam", "Valve"],
    "2dc8": ["8bitdo", "8BitDo"],
    "046d": ["logitech", "Logitech"],
    "0079": ["generic", "DragonRise"],
    "0810": ["generic", "Twin USB"],
    "0e6f": ["xbox", "PDP"],
    "0f0d": ["generic", "Hori"],
    "24c6": ["xbox", "PowerA"],
    "20d6": ["xbox", "PowerA"],
    "146b": ["playstation", "Nacon"],
    "3285": ["playstation", "Nacon"],
    "11c9": ["playstation", "Nacon"],
    "1532": ["xbox", "Razer"],
    "1689": ["xbox", "Razer"],
    "2563": ["generic", "ShanWan"],
    "0583": ["generic", "Padix"],
    "06a3": ["generic", "Saitek"],
    "044f": ["generic", "Thrustmaster"],
    "1a34": ["generic", "ACRUX"],
    "2f24": ["nintendo", "GuliKit"],
    "3537": ["xbox", "GameSir"],
    "1bad": ["xbox", "Harmonix / Mad Catz"],
    "0738": ["xbox", "Mad Catz"],
    "0e8f": ["generic", "GreenAsia"],
    "1949": ["generic", "Amazon Luna"],
    "05ac": ["generic", "Apple"],
    "0955": ["generic", "NVIDIA Shield"],
    "2e24": ["nintendo", "Hyperkin"],
    "1038": ["generic", "SteelSeries"],
    "0b05": ["xbox", "ASUS ROG"],
    "2c22": ["generic", "Qanba"],
    "0c12": ["generic", "Zeroplus"],
    "12bd": ["generic", "Generic HID"],
    "1345": ["generic", "Generic HID"],
    "0925": ["generic", "Lakeview Research"],
    "0e4c": ["generic", "Radica"],
    "0f30": ["generic", "Qanba / Jess"],
    "1d79": ["generic", "Dhadak"],
    "2f0e": ["xbox", "Snakebyte"],
    "3344": ["nintendo", "Retro-Bit"],
    "0f0e": ["generic", "Hori"],
    "1235": ["generic", "Focusrite"],
    "2810": ["generic", "Retro Freak"],
    "3820": ["generic", "Backbone"],
    "05fe": ["generic", "Chic"],
    "1c59": ["generic", "Elecom"],
    "056e": ["generic", "Elecom"],
    "0d9d": ["generic", "Gamevice"],
    "2717": ["generic", "Xiaomi"],
    "27f8": ["nintendo", "Mayflash"],
    "1209": ["generic", "Open hardware"],
  };

  const PRODUCTS = {
    // Microsoft
    "045e:0202": "Xbox Controller",
    "045e:0285": "Xbox Controller S",
    "045e:0289": "Xbox Controller S",
    "045e:028e": "Xbox 360 Controller",
    "045e:028f": "Xbox 360 Wireless Controller",
    "045e:0291": "Xbox 360 Wireless Receiver",
    "045e:02a1": "Xbox 360 Wireless Receiver",
    "045e:02d1": "Xbox One Controller",
    "045e:02dd": "Xbox One Controller (2015)",
    "045e:02e3": "Xbox One Elite Controller",
    "045e:02ea": "Xbox One S Controller",
    "045e:02fd": "Xbox One S Controller (Bluetooth)",
    "045e:02e0": "Xbox One S Controller (Bluetooth)",
    "045e:0b00": "Xbox Elite Series 2",
    "045e:0b05": "Xbox Elite Series 2 (Bluetooth)",
    "045e:0b22": "Xbox Elite Series 2 (Bluetooth)",
    "045e:0b12": "Xbox Series X|S Controller",
    "045e:0b13": "Xbox Series X|S Controller (Bluetooth)",
    "045e:0b20": "Xbox Series X|S Controller (Bluetooth)",
    "045e:0b21": "Xbox Adaptive Controller",
    "045e:0b0a": "Xbox Adaptive Controller",
    "045e:0b0c": "Xbox Adaptive Controller (Bluetooth)",
    "045e:028b": "Xbox 360 Big Button",
    // Sony
    "054c:0268": "DualShock 3 (PS3)",
    "054c:042f": "PS3 Navigation Controller",
    "054c:05c4": "DualShock 4 (PS4)",
    "054c:09cc": "DualShock 4 v2 (PS4)",
    "054c:0ba0": "DualShock 4 USB Wireless Adaptor",
    "054c:0ce6": "DualSense (PS5)",
    "054c:0df2": "DualSense Edge (PS5)",
    "054c:0e5f": "PlayStation Access Controller",
    "054c:0cda": "PlayStation Classic Controller",
    "054c:0dfc": "DualSense (PS5)",
    "054c:0dfe": "DualSense (PS5)",
    // Nintendo
    "057e:2006": "Joy-Con (L)",
    "057e:2007": "Joy-Con (R)",
    "057e:2008": "Joy-Con pair",
    "057e:2009": "Switch Pro Controller",
    "057e:200e": "Joy-Con Charging Grip",
    "057e:2017": "SNES Controller (Switch Online)",
    "057e:2019": "N64 Controller (Switch Online)",
    "057e:201e": "SEGA Genesis Controller (Switch Online)",
    "057e:2073": "Switch 2 Pro Controller",
    "057e:2069": "Joy-Con 2 (L)",
    "057e:206a": "Joy-Con 2 (R)",
    "057e:2066": "Switch 2 GameCube Controller",
    "057e:0337": "GameCube Adapter",
    "057e:0306": "Wii Remote",
    "057e:0330": "Wii U Pro Controller",
    // Google / Valve / Amazon
    "18d1:9400": "Stadia Controller",
    "28de:1102": "Steam Controller",
    "28de:1142": "Steam Controller (wireless)",
    "28de:1205": "Steam Deck",
    "28de:11ff": "Steam Virtual Gamepad",
    "1949:0419": "Amazon Luna Controller",
    // 8BitDo
    "2dc8:2830": "8BitDo Ultimate",
    "2dc8:3106": "8BitDo Ultimate 2.4G",
    "2dc8:3109": "8BitDo Ultimate (Bluetooth)",
    "2dc8:6001": "8BitDo SN30 Pro",
    "2dc8:6002": "8BitDo SN30 Pro+",
    "2dc8:6003": "8BitDo Pro 2",
    "2dc8:6100": "8BitDo Pro 2 (wired)",
    "2dc8:5006": "8BitDo M30",
    "2dc8:5106": "8BitDo M30 (wired)",
    "2dc8:9020": "8BitDo Zero 2",
    "2dc8:3010": "8BitDo Lite 2",
    "2dc8:310a": "8BitDo Ultimate 2C",
    "2dc8:3012": "8BitDo Ultimate 2C (Bluetooth)",
    "2dc8:2000": "8BitDo Ultimate (Switch)",
    "2dc8:ab20": "8BitDo SN30 Pro (Xinput)",
    "2dc8:ab11": "8BitDo F30",
    "2dc8:ab12": "8BitDo N30",
    "2dc8:ab21": "8BitDo SF30",
    "2dc8:9001": "8BitDo NES30 Pro",
    // Logitech
    "046d:c216": "Logitech Dual Action",
    "046d:c218": "Logitech RumblePad 2",
    "046d:c219": "Logitech Cordless RumblePad 2",
    "046d:c21d": "Logitech F310",
    "046d:c21e": "Logitech F510",
    "046d:c21f": "Logitech F710",
    "046d:c242": "Logitech ChillStream",
    "046d:c20d": "Logitech Precision Gamepad",
    // PDP / PowerA / Hori / Razer / others (Xbox licensed)
    "0e6f:0213": "PDP Afterglow Xbox 360",
    "0e6f:02a4": "PDP Wired Controller Xbox One",
    "0e6f:0246": "PDP Rock Candy Xbox One",
    "0e6f:02de": "PDP Afterglow Xbox One",
    "0e6f:0413": "PDP Afterglow Xbox Series",
    "24c6:541a": "PowerA Mini Xbox One",
    "24c6:543a": "PowerA Spectra Xbox One",
    "20d6:2001": "PowerA Enhanced Xbox Series",
    "20d6:a713": "PowerA Nano Enhanced Xbox Series",
    "0f0d:0067": "Hori Horipad Xbox One",
    "0f0d:00c1": "Hori Horipad Switch",
    "0f0d:0092": "Hori Pokken Tournament Pad",
    "0f0d:00f6": "Hori Fighting Commander",
    "1532:0a00": "Razer Atrox",
    "1532:0a03": "Razer Wildcat",
    "1532:0a14": "Razer Wolverine Ultimate",
    "1532:0a29": "Razer Wolverine V2",
    "1532:0a3f": "Razer Kishi V2",
    "3537:1004": "GameSir T4 Pro",
    "3537:1010": "GameSir G7",
    "3537:1018": "GameSir G7 SE",
    "3537:1020": "GameSir Nova",
    "2f24:0091": "GuliKit KingKong 2 Pro",
    "2f24:0135": "GuliKit KingKong 3",
    "1038:1412": "SteelSeries Stratus Duo",
    "1038:1418": "SteelSeries Stratus Duo (Bluetooth)",
    "0955:7210": "NVIDIA Shield Controller",
    "0955:7214": "NVIDIA Shield Controller (2017)",
    "3820:0009": "Backbone One",
    "0b05:1abe": "ROG Raikiri Pro",
    "0d9d:0101": "Gamevice",
    // Generic HID / adapters
    "0079:0006": "Generic USB Joystick (DragonRise)",
    "0079:0011": "SNES USB Gamepad (DragonRise)",
    "0079:1800": "Mayflash Wii U Pro Adapter",
    "0079:1843": "Mayflash GameCube Adapter",
    "0079:1844": "Mayflash GameCube Adapter (Wii U mode)",
    "0079:181b": "Venom Arcade Stick",
    "0810:0001": "Twin USB Joystick (PS2 adapter)",
    "0810:0003": "Twin USB Gamepad",
    "0810:e501": "SNES USB Gamepad",
    "2563:0523": "ShanWan Wireless Gamepad",
    "2563:0526": "ShanWan Gamepad (PS3 mode)",
    "2563:0575": "ShanWan Gamepad (Android)",
    "0583:2060": "Padix iBuffalo SNES",
    "0583:a000": "Padix / iBuffalo Gamepad",
    "0e8f:0003": "GreenAsia USB Gamepad",
    "0e8f:0012": "GreenAsia Dual Shock",
    "0e8f:3013": "GreenAsia Twin Joystick",
    "0e8f:310d": "GreenAsia Wireless Gamepad",
    "06a3:0f07": "Saitek P2500",
    "06a3:5f0d": "Saitek P3600",
    "044f:b315": "Thrustmaster Firestorm Dual Analog",
    "044f:b323": "Thrustmaster Dual Trigger",
    "044f:b326": "Thrustmaster GPX",
    "044f:d001": "Thrustmaster T Mini",
    "1a34:0836": "ACRUX Gamepad",
    "1a34:0802": "ACRUX Gamepad",
    "2717:3144": "Xiaomi Mi Gamepad",
    "1c59:0026": "Elecom Gamepad",
    "0c12:0e10": "Zeroplus Gamepad",
    "12bd:d012": "Generic Gamepad (12bd)",
    "12bd:d015": "Generic Gamepad (12bd)",
    "146b:0601": "Nacon Revolution Pro",
    "146b:0d01": "Nacon Revolution Pro 2",
    "146b:0d02": "Nacon Revolution Pro 3",
    "146b:0d10": "Nacon Revolution Unlimited",
    "146b:0d13": "Nacon Revolution 5 Pro",
    "3285:0d16": "Nacon Revolution 5 Pro (PS5)",
    "2e24:1688": "Hyperkin X91",
    "2e24:0652": "Hyperkin Duke",
    "3344:1701": "Retro-Bit Sega Saturn",
    "05ac:0055": "Apple MFi Controller",
  };

  /* ------------------------------------------------------------------ *
   *  Driver pack 2 — raw layouts (browser did NOT recognise the pad)
   *  Source descriptors: how to read a Standard button from raw data.
   * ------------------------------------------------------------------ */
  const b = (i) => ({ type: "button", index: i });
  const ax = (i, dir) => ({ type: "axis", index: i, dir }); // value = max(0, dir * axis)
  const trig = (i) => ({ type: "trigger", index: i }); // signed axis -1..1 → 0..1
  const hat = (i, d) => ({ type: "hat", index: i, dir: d }); // 8-way hat on one axis

  function layout(def, axes, meta) {
    const out = new Array(17).fill(null);
    for (const k of Object.keys(def)) out[STD[k]] = def[k];
    return { buttons: out, axes: { lx: axes.lx, ly: axes.ly, rx: axes.rx, ry: axes.ry }, meta: meta || {} };
  }

  const LAYOUTS = {
    // Browser already normalised → identity
    standard: layout(
      { A: b(0), B: b(1), X: b(2), Y: b(3), LB: b(4), RB: b(5), LT: b(6), RT: b(7), SELECT: b(8), START: b(9), LS: b(10), RS: b(11), UP: b(12), DOWN: b(13), LEFT: b(14), RIGHT: b(15), HOME: b(16) },
      { lx: 0, ly: 1, rx: 2, ry: 3 },
      { name: "Standard Gamepad" }
    ),
    // Linux evdev order (Firefox on Linux, Chrome Linux fallbacks): Xbox 360 / One / Series, xpad driver
    "xinput-linux": layout(
      { A: b(0), B: b(1), X: b(2), Y: b(3), LB: b(4), RB: b(5), LT: trig(2), RT: trig(5), SELECT: b(6), START: b(7), HOME: b(8), LS: b(9), RS: b(10), UP: ax(7, -1), DOWN: ax(7, 1), LEFT: ax(6, -1), RIGHT: ax(6, 1) },
      { lx: 0, ly: 1, rx: 3, ry: 4 },
      { name: "Xbox (Linux raw)" }
    ),
    // Xbox with d-pad as buttons 11-14 (xpad "dpad_to_buttons")
    "xinput-linux-dpadbtn": layout(
      { A: b(0), B: b(1), X: b(2), Y: b(3), LB: b(4), RB: b(5), LT: trig(2), RT: trig(5), SELECT: b(6), START: b(7), HOME: b(8), LS: b(9), RS: b(10), UP: b(11), DOWN: b(12), LEFT: b(13), RIGHT: b(14) },
      { lx: 0, ly: 1, rx: 3, ry: 4 },
      { name: "Xbox (Linux raw, d-pad buttons)" }
    ),
    // DualShock 4 / DualSense through hid-sony / hid-playstation (Firefox Linux)
    "ds4-linux": layout(
      { A: b(0), B: b(1), Y: b(2), X: b(3), LB: b(4), RB: b(5), LT: trig(2), RT: trig(5), SELECT: b(8), START: b(9), HOME: b(10), LS: b(11), RS: b(12), UP: ax(7, -1), DOWN: ax(7, 1), LEFT: ax(6, -1), RIGHT: ax(6, 1) },
      { lx: 0, ly: 1, rx: 3, ry: 4 },
      { name: "PlayStation 4/5 (Linux raw)" }
    ),
    // DualShock 3 (sixaxis driver): d-pad as buttons 13-16, triggers as buttons
    "ds3-linux": layout(
      { A: b(0), B: b(1), Y: b(2), X: b(3), LB: b(4), RB: b(5), LT: b(6), RT: b(7), SELECT: b(8), START: b(9), HOME: b(10), LS: b(11), RS: b(12), UP: b(13), DOWN: b(14), LEFT: b(15), RIGHT: b(16) },
      { lx: 0, ly: 1, rx: 3, ry: 4 },
      { name: "PlayStation 3 (Linux raw)" }
    ),
    // DualShock 3 old order (triangle first): Windows generic drivers / Firefox
    "ds3-classic": layout(
      { Y: b(0), B: b(1), A: b(2), X: b(3), LT: b(4), RT: b(5), LB: b(6), RB: b(7), SELECT: b(8), START: b(9), LS: b(10), RS: b(11), HOME: b(12), UP: b(13), DOWN: b(14), LEFT: b(15), RIGHT: b(16) },
      { lx: 0, ly: 1, rx: 2, ry: 3 },
      { name: "PlayStation 3 (classic raw)" }
    ),
    // DualShock 4 over DirectInput (Firefox on Windows): square first, hat on axis 9
    "ds4-windi": layout(
      { X: b(0), A: b(1), B: b(2), Y: b(3), LB: b(4), RB: b(5), LT: b(6), RT: b(7), SELECT: b(8), START: b(9), LS: b(10), RS: b(11), HOME: b(12), UP: hat(9, "up"), DOWN: hat(9, "down"), LEFT: hat(9, "left"), RIGHT: hat(9, "right") },
      { lx: 0, ly: 1, rx: 2, ry: 5 },
      { name: "PlayStation 4 (Windows raw)" }
    ),
    // DualSense over DirectInput (Firefox on Windows)
    "ds5-windi": layout(
      { X: b(0), A: b(1), B: b(2), Y: b(3), LB: b(4), RB: b(5), LT: b(6), RT: b(7), SELECT: b(8), START: b(9), LS: b(10), RS: b(11), HOME: b(12), UP: hat(9, "up"), DOWN: hat(9, "down"), LEFT: hat(9, "left"), RIGHT: hat(9, "right") },
      { lx: 0, ly: 1, rx: 2, ry: 5 },
      { name: "PlayStation 5 (Windows raw)" }
    ),
    // Switch Pro / Joy-Con grip through hid-nintendo (Firefox Linux): positional
    "switchpro-linux": layout(
      { A: b(0), B: b(1), Y: b(2), X: b(3), LB: b(4), RB: b(5), LT: b(6), RT: b(7), SELECT: b(8), START: b(9), HOME: b(10), LS: b(11), RS: b(12), UP: ax(5, -1), DOWN: ax(5, 1), LEFT: ax(4, -1), RIGHT: ax(4, 1) },
      { lx: 0, ly: 1, rx: 2, ry: 3 },
      { name: "Switch Pro (Linux raw)" }
    ),
    // Switch Pro over generic HID (Windows / macOS Firefox): B=0, A=1, Y=2, X=3 (labels) → positional
    "switchpro-hid": layout(
      { A: b(0), B: b(1), X: b(2), Y: b(3), LB: b(4), RB: b(5), LT: b(6), RT: b(7), SELECT: b(8), START: b(9), LS: b(10), RS: b(11), HOME: b(12), UP: hat(9, "up"), DOWN: hat(9, "down"), LEFT: hat(9, "left"), RIGHT: hat(9, "right") },
      { lx: 0, ly: 1, rx: 2, ry: 3 },
      { name: "Switch Pro (HID raw)" }
    ),
    // Logitech F310/F510/F710 in "D" mode, most PS-style generic HID pads over DirectInput
    "hid-generic-di": layout(
      { X: b(0), A: b(1), B: b(2), Y: b(3), LB: b(4), RB: b(5), LT: b(6), RT: b(7), SELECT: b(8), START: b(9), LS: b(10), RS: b(11), UP: hat(9, "up"), DOWN: hat(9, "down"), LEFT: hat(9, "left"), RIGHT: hat(9, "right") },
      { lx: 0, ly: 1, rx: 2, ry: 5 },
      { name: "Generic HID (DirectInput)" }
    ),
    // Same, right stick on axes 2/3 (macOS / Linux generic)
    "hid-generic-23": layout(
      { X: b(0), A: b(1), B: b(2), Y: b(3), LB: b(4), RB: b(5), LT: b(6), RT: b(7), SELECT: b(8), START: b(9), LS: b(10), RS: b(11), UP: hat(9, "up"), DOWN: hat(9, "down"), LEFT: hat(9, "left"), RIGHT: hat(9, "right") },
      { lx: 0, ly: 1, rx: 2, ry: 3 },
      { name: "Generic HID (hat, sticks 0-3)" }
    ),
    // Generic HID with d-pad on axes 4/5 or 6/7 (Linux generic joysticks)
    "hid-generic-dpadaxes": layout(
      { X: b(0), A: b(1), B: b(2), Y: b(3), LB: b(4), RB: b(5), LT: b(6), RT: b(7), SELECT: b(8), START: b(9), LS: b(10), RS: b(11), UP: ax(5, -1), DOWN: ax(5, 1), LEFT: ax(4, -1), RIGHT: ax(4, 1) },
      { lx: 0, ly: 1, rx: 2, ry: 3 },
      { name: "Generic HID (d-pad axes)" }
    ),
    // Twin USB Joystick (PS1/PS2 → USB adapters): triangle, circle, cross, square; L2 R2 L1 R1
    "twin-usb": layout(
      { Y: b(0), B: b(1), A: b(2), X: b(3), LT: b(4), RT: b(5), LB: b(6), RB: b(7), SELECT: b(8), START: b(9), LS: b(10), RS: b(11), UP: hat(9, "up"), DOWN: hat(9, "down"), LEFT: hat(9, "left"), RIGHT: hat(9, "right") },
      { lx: 0, ly: 1, rx: 3, ry: 2 },
      { name: "PS1/PS2 USB adapter" }
    ),
    // 16+ buttons, 4 axes, d-pad as buttons 12-15 (many Android / Bluetooth pads in raw mode)
    "hid-16b": layout(
      { A: b(0), B: b(1), X: b(2), Y: b(3), LB: b(4), RB: b(5), LT: b(6), RT: b(7), SELECT: b(8), START: b(9), LS: b(10), RS: b(11), UP: b(12), DOWN: b(13), LEFT: b(14), RIGHT: b(15), HOME: b(16) },
      { lx: 0, ly: 1, rx: 2, ry: 3 },
      { name: "Generic (buttons 0-15)" }
    ),
    // Android raw (Chrome Android w/o standard mapping): Xbox/PS labels via Android key codes
    "android-raw": layout(
      { A: b(0), B: b(1), X: b(2), Y: b(3), LB: b(4), RB: b(5), LT: ax(4, 1), RT: ax(5, 1), SELECT: b(6), START: b(7), LS: b(8), RS: b(9), HOME: b(10), UP: ax(7, -1), DOWN: ax(7, 1), LEFT: ax(6, -1), RIGHT: ax(6, 1) },
      { lx: 0, ly: 1, rx: 2, ry: 3 },
      { name: "Android raw" }
    ),
    // SNES / retro 8-10 button pads (no sticks): d-pad on axes 0/1
    "retro-8btn": layout(
      { A: b(1), B: b(2), X: b(0), Y: b(3), LB: b(4), RB: b(5), SELECT: b(8), START: b(9), UP: ax(1, -1), DOWN: ax(1, 1), LEFT: ax(0, -1), RIGHT: ax(0, 1) },
      { lx: 0, ly: 1, rx: -1, ry: -1 },
      { name: "Retro pad (SNES-style)" }
    ),
    // Stadia (Linux raw)
    "stadia-linux": layout(
      { A: b(0), B: b(1), X: b(2), Y: b(3), LB: b(4), RB: b(5), LT: trig(4), RT: trig(5), SELECT: b(6), START: b(7), HOME: b(8), LS: b(10), RS: b(11), UP: ax(7, -1), DOWN: ax(7, 1), LEFT: ax(6, -1), RIGHT: ax(6, 1) },
      { lx: 0, ly: 1, rx: 2, ry: 3 },
      { name: "Stadia (Linux raw)" }
    ),
  };

  // Vendor:product → raw layout per browser family when the browser does not say "standard"
  const RAW_BY_PRODUCT = {
    ff: {
      "045e:*": "xinput-linux",
      "054c:0268": "ds3-linux",
      "054c:*": "ds4-linux",
      "057e:2009": "switchpro-linux",
      "057e:2073": "switchpro-linux",
      "057e:*": "switchpro-hid",
      "046d:c21d": "hid-generic-di",
      "046d:c21e": "hid-generic-di",
      "046d:c21f": "hid-generic-di",
      "046d:*": "hid-generic-di",
      "0810:*": "twin-usb",
      "18d1:9400": "stadia-linux",
      "2dc8:*": "xinput-linux",
    },
    cr: {
      "045e:*": "xinput-linux",
      "054c:0268": "ds3-linux",
      "054c:*": "ds4-linux",
      "057e:*": "switchpro-linux",
      "046d:*": "hid-generic-di",
      "0810:*": "twin-usb",
      "2dc8:*": "xinput-linux",
    },
    // Safari / iOS: recognised pads are always "standard"; anything else goes through the heuristics
    sf: {},
  };

  /* ------------------------------------------------------------------ *
   *  Helpers
   * ------------------------------------------------------------------ */
  const nativeGetGamepads = (function () {
    const fn = navigator.getGamepads || navigator.webkitGetGamepads;
    return fn ? fn.bind(navigator) : () => [];
  })();

  let source = nativeGetGamepads; // swappable for tests (setSource)

  function browserFamily() {
    const ua = navigator.userAgent || "";
    if (/Firefox\//.test(ua)) return "ff";
    const apple = /Apple/i.test(navigator.vendor || "");
    if (apple && /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\/|CriOS\//.test(ua)) return "sf";
    return "cr";
  }
  const FAMILY = browserFamily();

  function hex4(s) {
    return String(s || "").toLowerCase().padStart(4, "0").slice(-4);
  }

  function parseIds(id) {
    const s = String(id || "");
    let m = s.match(/Vendor:\s*([0-9a-fA-F]{1,4})\s*Product:\s*([0-9a-fA-F]{1,4})/);
    if (m) return { vendor: hex4(m[1]), product: hex4(m[2]) };
    m = s.match(/^([0-9a-fA-F]{1,4})-([0-9a-fA-F]{1,4})-/); // Firefox: "054c-09cc-Wireless Controller"
    if (m) return { vendor: hex4(m[1]), product: hex4(m[2]) };
    m = s.match(/\b([0-9a-fA-F]{4})[:_]([0-9a-fA-F]{4})\b/);
    if (m) return { vendor: hex4(m[1]), product: hex4(m[2]) };
    return { vendor: "", product: "" };
  }

  function brandFromName(name) {
    const n = String(name || "").toLowerCase();
    if (/xbox|x-input|xinput|microsoft/.test(n)) return "xbox";
    if (/dualsense|dualshock|playstation|wireless controller|sony|\bps[345]\b|sixaxis/.test(n)) return "playstation";
    if (/nintendo|switch|pro controller|joy-con|joycon|gamecube/.test(n)) return "nintendo";
    if (/stadia/.test(n)) return "stadia";
    if (/steam|valve/.test(n)) return "steam";
    if (/8bitdo|8 bitdo/.test(n)) return "8bitdo";
    if (/logitech|logicool/.test(n)) return "logitech";
    if (/luna/.test(n)) return "generic";
    return "generic";
  }

  function cleanName(id) {
    return String(id || "")
      .replace(/\s*\((?:STANDARD GAMEPAD\s*)?Vendor:[^)]*\)\s*/i, " ")
      .replace(/\(STANDARD GAMEPAD\)/i, "")
      .replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, "")
      .replace(/\s+Extended Gamepad$/i, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function identify(gp) {
    const id = gp.id || "";
    const { vendor, product } = parseIds(id);
    const vend = VENDORS[vendor];
    let brand = vend ? vend[0] : brandFromName(id);
    if (brand === "generic" && vend) brand = vend[0];
    let model = PRODUCTS[`${vendor}:${product}`] || cleanName(id) || "Controller";
    if (/^xinput$/i.test(model)) model = "Xbox Controller (XInput)"; // Firefox on Windows
    const labelStyle = brand === "playstation" ? "playstation" : brand === "nintendo" ? "nintendo" : brand === "xbox" || brand === "stadia" || brand === "steam" || brand === "8bitdo" || brand === "logitech" ? "xbox" : "generic";
    const key = `${FAMILY}:${vendor && product ? `${vendor}:${product}` : cleanName(id).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    return {
      id,
      key,
      vendor,
      product,
      brand,
      maker: vend ? vend[1] : "",
      model,
      labelStyle,
      known: !!PRODUCTS[`${vendor}:${product}`] || !!vend,
      mapping: gp.mapping || "",
      buttons: gp.buttons ? gp.buttons.length : 0,
      axes: gp.axes ? gp.axes.length : 0,
    };
  }

  function isVirtual(gp) {
    return !gp || !!gp.pixrModels || /Emulated Gamepad|PIXR Controller/i.test(gp.id || "");
  }

  /* ------------------------------------------------------------------ *
   *  Preferences & custom maps (localStorage, shared by shell + engine)
   * ------------------------------------------------------------------ */
  let prefsCache = null;
  let prefsCacheAt = 0;
  function getPrefs() {
    const now = Date.now();
    if (prefsCache && now - prefsCacheAt < 400) return prefsCache;
    let p = null;
    try {
      p = JSON.parse(localStorage.getItem(PREF_KEY) || "null");
    } catch (_) {
      p = null;
    }
    prefsCache = Object.assign({}, DEFAULTS, p || {});
    prefsCacheAt = now;
    return prefsCache;
  }
  function setPrefs(patch) {
    const next = Object.assign({}, getPrefs(), patch || {});
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(next));
    } catch (_) {}
    prefsCache = next;
    prefsCacheAt = Date.now();
    emit("prefs", next);
    return next;
  }
  function getCustomMap(key) {
    try {
      const m = JSON.parse(localStorage.getItem(MAP_PREFIX + key) || "null");
      if (m && Array.isArray(m.buttons) && m.axes) return m;
    } catch (_) {}
    return null;
  }
  function setCustomMap(key, map) {
    try {
      if (map) localStorage.setItem(MAP_PREFIX + key, JSON.stringify(map));
      else localStorage.removeItem(MAP_PREFIX + key);
    } catch (_) {}
    layoutCache.clear();
    emit("prefs", getPrefs());
  }
  function listCustomMaps() {
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(MAP_PREFIX)) out.push(k.slice(MAP_PREFIX.length));
      }
    } catch (_) {}
    return out;
  }

  /* ------------------------------------------------------------------ *
   *  Layout selection
   * ------------------------------------------------------------------ */
  function lookupRaw(info) {
    const table = RAW_BY_PRODUCT[FAMILY] || {};
    if (info.vendor && info.product) {
      if (table[`${info.vendor}:${info.product}`]) return table[`${info.vendor}:${info.product}`];
      if (table[`${info.vendor}:*`]) return table[`${info.vendor}:*`];
    }
    if (table["*"]) return table["*"];
    return null;
  }

  function guessLayout(gp, info) {
    const nb = gp.buttons.length;
    const na = gp.axes.length;
    if (/Android/i.test(navigator.userAgent) && na >= 8 && nb <= 12) return "android-raw";
    if (info.brand === "playstation") {
      if (nb >= 17 && na <= 4) return "ds3-linux";
      if (na >= 8) return "ds4-linux";
      if (na >= 10) return "ds4-windi";
      return "ds4-windi";
    }
    if (info.brand === "nintendo") {
      if (na >= 6 && nb >= 13 && na < 9) return "switchpro-linux";
      return "switchpro-hid";
    }
    if (info.brand === "xbox" || info.brand === "8bitdo") {
      if (na >= 8) return "xinput-linux";
      if (nb >= 15 && na <= 6) return "xinput-linux-dpadbtn";
      if (nb >= 16) return "hid-16b";
    }
    if (na >= 10) return "hid-generic-di";
    if (na >= 8) return "xinput-linux";
    if (na >= 6 && na < 8) return "hid-generic-dpadaxes";
    if (nb >= 16) return "hid-16b";
    if (na <= 2 && nb <= 12) return "retro-8btn";
    if (nb >= 12 && na >= 4) return "hid-generic-23";
    return "standard";
  }

  const layoutCache = new Map();
  function pickLayout(gp, info) {
    const cacheKey = `${info.key}|${gp.mapping}|${gp.buttons.length}|${gp.axes.length}`;
    if (layoutCache.has(cacheKey)) return layoutCache.get(cacheKey);
    let result;
    const custom = getCustomMap(info.key);
    if (custom) {
      result = { id: "custom", layout: customToLayout(custom), source: "custom", name: "Custom (calibrated)" };
    } else if (gp.mapping === "standard") {
      result = { id: "standard", layout: LAYOUTS.standard, source: "browser", name: "Standard Gamepad (browser)" };
    } else {
      const raw = lookupRaw(info);
      if (raw && LAYOUTS[raw]) result = { id: raw, layout: LAYOUTS[raw], source: "pack", name: LAYOUTS[raw].meta.name };
      else {
        const g = guessLayout(gp, info);
        result = { id: g, layout: LAYOUTS[g], source: "guess", name: LAYOUTS[g].meta.name };
      }
    }
    layoutCache.set(cacheKey, result);
    return result;
  }

  function customToLayout(map) {
    const buttons = new Array(17).fill(null);
    for (let i = 0; i < 17; i++) buttons[i] = map.buttons[i] || null;
    return { buttons, axes: Object.assign({ lx: 0, ly: 1, rx: 2, ry: 3 }, map.axes), meta: { name: "Custom" } };
  }

  /* ------------------------------------------------------------------ *
   *  Reading a raw gamepad through a layout → Standard state
   * ------------------------------------------------------------------ */
  const HAT_DIRS = ["up", "up-right", "right", "down-right", "down", "down-left", "left", "up-left"];
  function hatDirs(v) {
    if (typeof v !== "number" || !isFinite(v) || Math.abs(v) > 1.05) return null;
    const idx = Math.round(((v + 1) / 2) * 7) % 8;
    return HAT_DIRS[idx];
  }

  function readSource(gp, s) {
    if (!s) return 0;
    const bt = gp.buttons;
    const axes = gp.axes;
    switch (s.type) {
      case "button": {
        const x = bt[s.index];
        if (x == null) return 0;
        if (typeof x === "object") return x.pressed ? Math.max(0.5, x.value || 0) : x.value || 0;
        return Number(x) || 0;
      }
      case "axis": {
        const v = axes[s.index];
        if (typeof v !== "number") return 0;
        return Math.max(0, s.dir * v);
      }
      case "trigger": {
        const v = axes[s.index];
        if (typeof v !== "number") return 0;
        return Math.max(0, Math.min(1, (v + 1) / 2));
      }
      case "hat": {
        const d = hatDirs(axes[s.index]);
        if (!d) return 0;
        return d === s.dir || d.split("-").includes(s.dir) ? 1 : 0;
      }
      case "hatval": {
        const v = axes[s.index];
        return typeof v === "number" && Math.abs(v - s.value) < 0.08 ? 1 : 0;
      }
      default:
        return 0;
    }
  }

  function axisValue(gp, spec) {
    if (spec == null) return 0;
    if (typeof spec === "number") {
      const v = gp.axes[spec];
      return spec >= 0 && typeof v === "number" ? v : 0;
    }
    const v = gp.axes[spec.index];
    if (typeof v !== "number") return 0;
    return spec.invert ? -v : v;
  }

  function deadzone(x, y, dz) {
    const m = Math.hypot(x, y);
    if (m < dz) return [0, 0];
    const k = Math.min(1, (m - dz) / (1 - dz)) / m;
    return [x * k, y * k];
  }

  function readState(gp, layout, prefs) {
    const buttons = new Float32Array(17);
    for (let i = 0; i < 17; i++) buttons[i] = Math.min(1, readSource(gp, layout.buttons[i]));
    if (prefs.swapAB) {
      let t = buttons[0]; buttons[0] = buttons[1]; buttons[1] = t;
      t = buttons[2]; buttons[2] = buttons[3]; buttons[3] = t;
    }
    let lx = axisValue(gp, layout.axes.lx);
    let ly = axisValue(gp, layout.axes.ly);
    let rx = axisValue(gp, layout.axes.rx);
    let ry = axisValue(gp, layout.axes.ry);
    if (prefs.swapSticks) {
      [lx, rx] = [rx, lx];
      [ly, ry] = [ry, ly];
    }
    if (prefs.invertLookY) ry = -ry;
    const dz = Math.max(0, Math.min(0.6, Number(prefs.deadzone) || 0));
    [lx, ly] = deadzone(lx, ly, dz);
    [rx, ry] = deadzone(rx, ry, dz);
    // Left stick doubles as d-pad in menus: nothing to do, SDL handles both.
    return { buttons, axes: [lx, ly, rx, ry] };
  }

  /* ------------------------------------------------------------------ *
   *  Registry, polling, events
   * ------------------------------------------------------------------ */
  const handlers = { connect: new Set(), disconnect: new Set(), prefs: new Set(), frame: new Set() };
  function on(type, fn) {
    handlers[type]?.add(fn);
    return () => handlers[type]?.delete(fn);
  }
  function emit(type, payload) {
    for (const fn of handlers[type] || []) {
      try { fn(payload); } catch (e) { console.warn("[PixrPad]", e); }
    }
  }

  const known = new Map(); // gp.index → info
  let timer = 0;
  let lastFrame = null;

  function physicalPads() {
    let list = [];
    try {
      list = source() || [];
    } catch (_) {
      list = [];
    }
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const gp = list[i];
      if (!gp || !gp.connected || isVirtual(gp)) continue;
      out.push(gp);
    }
    return out;
  }

  function snapshot() {
    const prefs = getPrefs();
    const pads = physicalPads();
    const seen = new Set();
    const out = [];
    for (const gp of pads) {
      seen.add(gp.index);
      let info = known.get(gp.index);
      if (!info || info.id !== gp.id) {
        info = identify(gp);
        info.index = gp.index;
        known.set(gp.index, info);
        emit("connect", info);
      }
      const chosen = pickLayout(gp, info);
      const state = readState(gp, chosen.layout, prefs);
      out.push({ gp, info, layout: chosen, state });
    }
    for (const [idx, info] of known) {
      if (!seen.has(idx)) {
        known.delete(idx);
        emit("disconnect", info);
      }
    }
    lastFrame = out;
    return out;
  }

  /** Merge every physical controller into one Standard state (any pad drives the game). */
  function merged(snaps) {
    const buttons = new Float32Array(17);
    const axes = [0, 0, 0, 0];
    for (const s of snaps) {
      for (let i = 0; i < 17; i++) if (s.state.buttons[i] > buttons[i]) buttons[i] = s.state.buttons[i];
      for (let j = 0; j < 4; j++) if (Math.abs(s.state.axes[j]) > Math.abs(axes[j])) axes[j] = s.state.axes[j];
    }
    return { buttons, axes };
  }

  function tick() {
    const snaps = snapshot();
    emit("frame", snaps);
  }
  function start() {
    if (timer) return;
    timer = setInterval(tick, 16);
    tick();
  }
  function stop() {
    if (timer) clearInterval(timer);
    timer = 0;
  }

  // Native connect/disconnect events (Safari/iOS sometimes only expose pads after these)
  try {
    window.addEventListener("gamepadconnected", () => { try { tick(); } catch (_) {} }, true);
    window.addEventListener("gamepaddisconnected", () => { try { tick(); } catch (_) {} }, true);
  } catch (_) {}

  /* ------------------------------------------------------------------ *
   *  Engine shim (iframe): one clean Standard controller for SDL
   * ------------------------------------------------------------------ */
  let shimInstalled = false;
  let suspended = false; // calibration wizard running in the shell: keep presses out of the game
  function makeVirtual(m, snaps) {
    const names = snaps.map((s) => s.info.model).join(" + ");
    const buttons = new Array(17);
    for (let i = 0; i < 17; i++) {
      const v = m.buttons[i];
      buttons[i] = { pressed: v > 0.5, touched: v > 0.02, value: v };
    }
    return {
      // Same name as the touch emulator's pad: SDL derives the joystick GUID / mapping from the
      // name, so the game sees one stable "Standard Gamepad" whether the controller was paired
      // before launch or plugged in mid-game (and no brand word can trigger a wrong built-in map).
      id: "Emulated Gamepad 0 (Xinput STANDARD GAMEPAD)",
      pixrModels: names,
      index: 0,
      connected: true,
      mapping: "standard",
      timestamp: performance.now(),
      axes: m.axes.slice(),
      buttons,
      hapticActuators: [],
      vibrationActuator: snaps[0]?.gp?.vibrationActuator || null,
    };
  }

  function installShim() {
    if (shimInstalled) return;
    shimInstalled = true;
    // 1. SDL / GamepadEmulator must never see raw physical pads (wrong layouts, phantom joysticks)
    const swallow = (ev) => {
      const gp = ev.gamepad;
      if (gp && gp.emulation === undefined && !isVirtual(gp)) {
        ev.stopImmediatePropagation();
        try { tick(); } catch (_) {}
      }
    };
    window.addEventListener("gamepadconnected", swallow, true);
    window.addEventListener("gamepaddisconnected", swallow, true);
    // 2. getGamepads → [virtual standard pad] (index 0) or []
    const shimmed = function () {
      const prefs = getPrefs();
      if (!prefs.enabled || suspended) return [];
      const snaps = snapshot();
      if (!snaps.length) return [];
      return [makeVirtual(merged(snaps), snaps)];
    };
    try {
      Object.defineProperty(navigator, "getGamepads", { configurable: true, writable: true, value: shimmed });
    } catch (_) {
      try { navigator.getGamepads = shimmed; } catch (_) {}
    }
    start();
  }

  /* ------------------------------------------------------------------ *
   *  Calibration helpers (wizard): capture "what moved" on a raw pad
   * ------------------------------------------------------------------ */
  function rawBaseline(gp) {
    return { buttons: Array.from(gp.buttons, (x) => (typeof x === "object" ? x.value || (x.pressed ? 1 : 0) : Number(x) || 0)), axes: Array.from(gp.axes) };
  }
  /** Returns a source descriptor for the first raw input that moved vs baseline, or null. */
  function detectChange(gp, base) {
    for (let i = 0; i < gp.buttons.length; i++) {
      const x = gp.buttons[i];
      const v = typeof x === "object" ? (x.pressed ? 1 : x.value || 0) : Number(x) || 0;
      if (v > 0.6 && (base.buttons[i] || 0) < 0.4) return b(i);
    }
    for (let i = 0; i < gp.axes.length; i++) {
      const v = gp.axes[i];
      const b0 = base.axes[i];
      if (typeof v !== "number" || typeof b0 !== "number") continue;
      const d = v - b0;
      if (Math.abs(d) < 0.55) continue;
      // hat axes rest > 1 (Chrome: 1.2857) or jump between discrete values
      if (Math.abs(b0) > 1.05 || (Math.abs(v) <= 1.0 && Math.abs(b0) <= 1.0 && isHatLike(gp, i))) {
        return { type: "hatval", index: i, value: Math.round(v * 1000) / 1000 };
      }
      // trigger resting at -1 → signed trigger
      if (b0 <= -0.9 && v > -0.3) return trig(i);
      return ax(i, d > 0 ? 1 : -1);
    }
    return null;
  }
  function isHatLike(gp, i) {
    // heuristic: hat axes usually sit at index >= 8 on DirectInput pads
    return i >= 8;
  }
  function detectAxis(gp, base) {
    let best = -1;
    let bestD = 0;
    for (let i = 0; i < gp.axes.length; i++) {
      const v = gp.axes[i];
      const b0 = base.axes[i];
      if (typeof v !== "number" || typeof b0 !== "number") continue;
      if (Math.abs(b0) > 1.05) continue; // hat
      const d = v - b0;
      if (Math.abs(d) > Math.abs(bestD) && Math.abs(d) > 0.55) {
        best = i;
        bestD = d;
      }
    }
    if (best < 0) return null;
    return { index: best, invert: bestD < 0 };
  }

  const api = {
    STD,
    STD_KEYS,
    LABELS,
    FAMILY,
    DEFAULTS,
    identify,
    parseIds,
    pickLayout,
    readState,
    snapshot,
    merged,
    physicalPads,
    getPrefs,
    setPrefs,
    getCustomMap,
    setCustomMap,
    listCustomMaps,
    on,
    start,
    stop,
    installShim,
    suspend(on) {
      suspended = !!on;
    },
    isSuspended() {
      return suspended;
    },
    rawBaseline,
    detectChange,
    detectAxis,
    labelsFor(info, prefs) {
      const p = prefs || getPrefs();
      const style = p.labels && p.labels !== "auto" ? p.labels : info ? info.labelStyle : "xbox";
      return LABELS[style] || LABELS.xbox;
    },
    stats() {
      return { vendors: Object.keys(VENDORS).length, models: Object.keys(PRODUCTS).length, layouts: Object.keys(LAYOUTS).length, family: FAMILY };
    },
    last() {
      return lastFrame || [];
    },
    /** Test hook: replace the gamepad source (array-returning function). */
    setSource(fn) {
      source = typeof fn === "function" ? fn : nativeGetGamepads;
      layoutCache.clear();
      known.clear();
    },
    supported: typeof navigator.getGamepads === "function" || typeof navigator.webkitGetGamepads === "function",
  };
  global.PixrPad = api;
})(window);
