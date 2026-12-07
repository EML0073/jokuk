/* Vice City touch chrome for the GTA III page.
   Left thumb walks (the character turns, it does not sidestep).
   A finger on the right orbits the camera. Buttons follow the same
   places as Vice City and change with car / gun / menu. */
(function () {
  var touch = /[?&]touch=1(?:&|$)/.test(location.search)
    || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  if (!touch) return;

  var body = document.body;
  body.dataset.isTouch = "1";
  body.dataset.stateCar = "0";
  body.dataset.stateBike = "0";
  body.dataset.stateGun = "0";
  body.dataset.stateMenu = "1";
  body.dataset.stateCutscene = "0";
  body.dataset.stateNearCar = "0";
  body.dataset.stateCarGun = "0";
  body.dataset.statePanzer = "0";
  body.dataset.stateCarWithWeapon = "0";
  body.dataset.stateHunter = "0";
  body.dataset.stateScopeMode = "0";
  body.dataset.stateScopeGun = "0";
  body.dataset.stateMobring = "0";
  body.dataset.stateJob = "0";
  body.dataset.stateDisableControls = "0";
  body.classList.add("gameIsStarted");
  try { window.__pixrInGame = true; } catch (_) {}

  var wrap = document.createElement("div");
  wrap.className = "touch-controls-wrapper";
  wrap.innerHTML = ''
    + '<div id="touch-move"></div>'
    + '<div id="move"><div class="vstick"><div class="vknob"></div></div></div>'
    + '<div class="touch-control radio"></div>'
    + '<div class="touch-control weapon"></div>'
    + '<div class="touch-control menu"></div>'
    + '<div class="touch-control fist"></div>'
    + '<div class="touch-control drift"></div>'
    + '<div class="touch-control run"></div>'
    + '<div class="touch-control car getIn"></div>'
    + '<div class="touch-control jump"></div>'
    + '<div class="touch-control camera"></div>'
    + '<div class="touch-control horn"></div>'
    + '<div class="touch-control fireRight"></div>'
    + '<div class="touch-control fireLeft"></div>';
  body.appendChild(wrap);

  window.__pixrHud = function (car, bike, gun, menu, cut, near) {
    body.dataset.stateCar = car ? "1" : "0";
    body.dataset.stateBike = bike ? "1" : "0";
    body.dataset.stateGun = gun ? "1" : "0";
    body.dataset.stateMenu = menu ? "1" : "0";
    body.dataset.stateCutscene = cut ? "1" : "0";
    body.dataset.stateNearCar = near ? "1" : "0";
    body.dataset.stateCarGun = (car && gun) ? "1" : "0";
  };

  function keyEvent(type, key, code, keyCode) {
    var ev = new KeyboardEvent(type, { key: key, code: code, bubbles: true, cancelable: true });
    try {
      Object.defineProperty(ev, "keyCode", { get: function () { return keyCode; } });
      Object.defineProperty(ev, "which", { get: function () { return keyCode; } });
    } catch (_) {}
    return ev;
  }

  var down = {};
  function setKey(name, on, key, code, keyCode) {
    if (!!down[name] === !!on) return;
    down[name] = !!on;
    var ev = keyEvent(on ? "keydown" : "keyup", key, code, keyCode);
    window.dispatchEvent(ev);
    var canvas = document.getElementById("canvas");
    if (canvas) canvas.dispatchEvent(ev);
  }

  function holdButton(el, press, release) {
    if (!el) return;
    var on = false;
    var start = function (e) {
      if (e.button != null && e.button !== 0) return;
      on = true;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      press();
      e.preventDefault();
    };
    var end = function () {
      if (!on) return;
      on = false;
      release();
    };
    el.addEventListener("pointerdown", start);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  function mouseButton(on) {
    var canvas = document.getElementById("canvas");
    var ev = new MouseEvent(on ? "mousedown" : "mouseup", {
      button: 0,
      buttons: on ? 1 : 0,
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: (window.innerWidth || 2) / 2,
      clientY: (window.innerHeight || 2) / 2
    });
    if (canvas) canvas.dispatchEvent(ev);
    window.dispatchEvent(ev);
  }

  function rightMouse(on) {
    var canvas = document.getElementById("canvas");
    var ev = new MouseEvent(on ? "mousedown" : "mouseup", {
      button: 2,
      buttons: on ? 2 : 0,
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: (window.innerWidth || 2) / 2,
      clientY: (window.innerHeight || 2) / 2
    });
    if (canvas) canvas.dispatchEvent(ev);
    window.dispatchEvent(ev);
  }

  var menuUi = function () {
    return body.dataset.stateMenu === "1" || body.dataset.stateCutscene === "1";
  };
  var inCar = function () { return body.dataset.stateCar === "1"; };

  holdButton(wrap.querySelector(".touch-control.menu"), function () {
    setKey("menu", true, "Escape", "Escape", 27);
  }, function () {
    setKey("menu", false, "Escape", "Escape", 27);
  });

  holdButton(wrap.querySelector(".touch-control.run"), function () {
    if (menuUi()) setKey("enter", true, "Enter", "Enter", 13);
    else if (inCar()) setKey("w", true, "w", "KeyW", 87);
    else setKey("shift", true, "Shift", "ShiftLeft", 16);
  }, function () {
    setKey("enter", false, "Enter", "Enter", 13);
    setKey("w", false, "w", "KeyW", 87);
    setKey("shift", false, "Shift", "ShiftLeft", 16);
  });

  holdButton(wrap.querySelector(".touch-control.jump"), function () {
    if (inCar()) setKey("s", true, "s", "KeyS", 83);
    else setKey("space", true, " ", "Space", 32);
  }, function () {
    setKey("s", false, "s", "KeyS", 83);
    setKey("space", false, " ", "Space", 32);
  });

  holdButton(wrap.querySelector(".touch-control.fist"), function () {
    mouseButton(true);
  }, function () {
    mouseButton(false);
  });

  holdButton(wrap.querySelector(".touch-control.fireRight"), function () {
    mouseButton(true);
  }, function () {
    mouseButton(false);
  });
  holdButton(wrap.querySelector(".touch-control.fireLeft"), function () {
    mouseButton(true);
  }, function () {
    mouseButton(false);
  });

  holdButton(wrap.querySelector(".touch-control.drift"), function () {
    if (inCar()) setKey("brake", true, " ", "Space", 32);
    else rightMouse(true);
  }, function () {
    setKey("brake", false, " ", "Space", 32);
    rightMouse(false);
  });

  holdButton(wrap.querySelector(".touch-control.car.getIn"), function () {
    if (menuUi()) setKey("esc2", true, "Escape", "Escape", 27);
    else setKey("enterCar", true, "f", "KeyF", 70);
  }, function () {
    setKey("esc2", false, "Escape", "Escape", 27);
    setKey("enterCar", false, "f", "KeyF", 70);
  });

  holdButton(wrap.querySelector(".touch-control.camera"), function () {
    setKey("cam", true, "c", "KeyC", 67);
  }, function () {
    setKey("cam", false, "c", "KeyC", 67);
  });

  holdButton(wrap.querySelector(".touch-control.horn"), function () {
    setKey("horn", true, "Shift", "ShiftLeft", 16);
  }, function () {
    setKey("horn", false, "Shift", "ShiftLeft", 16);
  });

  holdButton(wrap.querySelector(".touch-control.radio"), function () {
    setKey("radio", true, "r", "KeyR", 82);
  }, function () {
    setKey("radio", false, "r", "KeyR", 82);
  });

  var weapon = wrap.querySelector(".touch-control.weapon");
  if (weapon) {
    weapon.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      var canvas = document.getElementById("canvas");
      var ev = new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true });
      if (canvas) canvas.dispatchEvent(ev);
      window.dispatchEvent(ev);
    });
  }

  var zone = document.getElementById("touch-move");
  var visual = document.getElementById("move");
  var knob = visual.querySelector(".vknob");
  var origin = null;
  var stickId = null;
  var maxR = 56;

  function placeStick(x, y) {
    visual.classList.add("live");
    visual.style.setProperty("--pixr-stick-x", Math.round(x) + "px");
    visual.style.setProperty("--pixr-stick-y", Math.round(y) + "px");
  }
  function restStick() {
    visual.classList.remove("live");
    visual.style.removeProperty("--pixr-stick-x");
    visual.style.removeProperty("--pixr-stick-y");
    knob.style.transform = "translate(0,0)";
    setKey("w", false, "w", "KeyW", 87);
    setKey("a", false, "a", "KeyA", 65);
    setKey("s", false, "s", "KeyS", 83);
    setKey("d", false, "d", "KeyD", 68);
  }
  function applyStick(x, y) {
    var dx = x - origin.x;
    var dy = y - origin.y;
    var len = Math.hypot(dx, dy) || 1;
    var clamped = Math.min(len, maxR);
    var nx = dx / len * clamped;
    var ny = dy / len * clamped;
    knob.style.transform = "translate(" + nx + "px," + ny + "px)";
    var dead = 14;
    setKey("a", nx < -dead, "a", "KeyA", 65);
    setKey("d", nx > dead, "d", "KeyD", 68);
    setKey("w", ny < -dead, "w", "KeyW", 87);
    setKey("s", ny > dead, "s", "KeyS", 83);
  }

  zone.addEventListener("pointerdown", function (e) {
    if (e.target.closest && e.target.closest(".touch-control")) return;
    if (stickId != null) return;
    stickId = e.pointerId;
    origin = { x: e.clientX, y: e.clientY };
    placeStick(e.clientX, e.clientY);
    try { zone.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  zone.addEventListener("pointermove", function (e) {
    if (e.pointerId !== stickId || !origin) return;
    applyStick(e.clientX, e.clientY);
  });
  function endStick(e) {
    if (e.pointerId !== stickId) return;
    stickId = null;
    origin = null;
    restStick();
  }
  zone.addEventListener("pointerup", endStick);
  zone.addEventListener("pointercancel", endStick);
})();
