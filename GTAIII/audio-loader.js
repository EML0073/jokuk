/* Keep OpenAL's WebAudio graph alive, and load radio MP3s + cutscene
 * archive after game.data is mounted.
 *
 * The Play click is on the PARENT page. An iframe does not inherit that
 * user gesture, so OpenAL's AudioContext starts suspended until something
 * resumes it FROM INSIDE the iframe.
 */
(function () {
  var Orig = window.AudioContext || window.webkitAudioContext;
  if (!Orig || Orig.__pixrPatched) return;

  var contexts = [];
  var beeped = false;

  function note(msg) {
    try { console.log("[pixr-audio]", msg); } catch (_) {}
    try {
      if (window.Module && typeof window.Module.print === "function") {
        window.Module.print("INFO: " + msg);
      }
    } catch (_) {}
  }

  function kick(ctx) {
    if (!ctx || ctx.state !== "running") return;
    try {
      var buf = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch (_) {}
  }

  function beepOnce(ctx) {
    if (beeped || !ctx || ctx.state !== "running") return;
    beeped = true;
    try {
      var t0 = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.08, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.2);
      note("audio beep ok rate " + ctx.sampleRate);
    } catch (e) {
      note("audio beep failed " + (e && e.message ? e.message : e));
    }
  }

  function resumeOne(ctx) {
    if (!ctx || ctx.state === "closed") return;
    if (ctx.state === "running") {
      kick(ctx);
      beepOnce(ctx);
      return;
    }
    if (ctx.state !== "suspended" && ctx.state !== "interrupted") return;
    var p;
    try {
      p = ctx.resume();
    } catch (e) {
      note("audio resume failed " + (e && e.name ? e.name : e));
      return;
    }
    if (p && typeof p.then === "function") {
      p.then(function () {
        note("audio context " + ctx.state + " rate " + ctx.sampleRate);
        kick(ctx);
        beepOnce(ctx);
      }, function (err) {
        note("audio resume rejected " + (err && err.name ? err.name : "error"));
      });
    }
  }

  function resumeOpenAL() {
    try {
      if (typeof AL === "undefined" || !AL.contexts) return;
      var keys = Object.keys(AL.contexts);
      for (var i = 0; i < keys.length; i++) {
        var entry = AL.contexts[keys[i]];
        var ctx = entry && (entry.audioCtx || entry.ctx);
        if (ctx) {
          if (contexts.indexOf(ctx) < 0) contexts.push(ctx);
          resumeOne(ctx);
        }
      }
    } catch (e) {
      note("AL unlock failed " + (e && e.message ? e.message : e));
    }
  }

  function resumeAll() {
    for (var i = 0; i < contexts.length; i++) resumeOne(contexts[i]);
    resumeOpenAL();
  }

  try {
    var proto = Orig.prototype;
    var nativeCreate = proto.createBuffer;
    proto.createBuffer = function (channels, length, sampleRate) {
      try {
        return nativeCreate.call(this, channels, length, sampleRate);
      } catch (err) {
        var ctxRate = this.sampleRate;
        if (!(sampleRate > 0) || Math.abs(sampleRate - ctxRate) < 1) throw err;
        var outLen = Math.max(1, Math.round(length * ctxRate / sampleRate));
        var real = nativeCreate.call(this, channels, outLen, ctxRate);
        var ratio = ctxRate / sampleRate;
        var nativeGCD = real.getChannelData.bind(real);
        real.getChannelData = function (ch) {
          var dest = nativeGCD(ch);
          var tmp = new Float32Array(length);
          queueMicrotask(function () {
            var last = length - 1;
            for (var o = 0; o < outLen; o++) {
              var srcPos = o / ratio;
              var i0 = srcPos | 0;
              var f = srcPos - i0;
              var a = tmp[i0 > last ? last : i0] || 0;
              var b = tmp[(i0 + 1) > last ? last : (i0 + 1)] || 0;
              dest[o] = a + (b - a) * f;
            }
          });
          return tmp;
        };
        note("audio createBuffer resample " + sampleRate + " -> " + ctxRate);
        return real;
      }
    };
  } catch (_) {}

  function PatchedAudioContext(options) {
    var ctx;
    try {
      if (options && options.sampleRate) {
        try {
          ctx = new Orig(options);
        } catch (_) {
          ctx = new Orig();
        }
      } else {
        try {
          ctx = new Orig({ sampleRate: 32000 });
        } catch (_) {
          ctx = new Orig();
        }
      }
    } catch (e) {
      note("audio context failed " + (e && e.name ? e.name : e));
      throw e;
    }
    contexts.push(ctx);
    note("audio context " + ctx.state + " rate " + ctx.sampleRate);
    try {
      ctx.addEventListener("statechange", function () {
        note("audio context " + ctx.state);
        if (ctx.state === "running") {
          kick(ctx);
          beepOnce(ctx);
        }
      });
    } catch (_) {}
    resumeOne(ctx);
    return ctx;
  }
  PatchedAudioContext.prototype = Orig.prototype;
  PatchedAudioContext.__pixrPatched = true;
  try {
    Object.defineProperty(PatchedAudioContext, "name", { value: "AudioContext" });
  } catch (_) {}
  window.AudioContext = PatchedAudioContext;
  if (window.webkitAudioContext) window.webkitAudioContext = PatchedAudioContext;

  window.__pixrUnlockAudio = function () {
    window.__pixrAudioGesture = true;
    resumeAll();
  };
  window.__pixrAudioState = function () {
    resumeOpenAL();
    return contexts.map(function (c) {
      return c ? c.state + "@" + c.sampleRate : "null";
    }).join(",") || "none";
  };

  ["pointerdown", "mousedown", "keydown", "touchstart", "click"].forEach(function (ev) {
    window.addEventListener(ev, function () {
      window.__pixrUnlockAudio();
    }, true);
  });
  window.addEventListener("message", function (ev) {
    var d = ev && ev.data;
    if (d && typeof d === "object" && d.event === "pixr-unlock") {
      window.__pixrUnlockAudio();
    }
  });

  setInterval(function () {
    var ua = navigator.userActivation;
    if (window.__pixrAudioGesture || (ua && (ua.isActive || ua.hasBeenActive))) {
      resumeAll();
    } else {
      resumeOpenAL();
    }
  }, 400);
})();

function pixrWriteFsFile(Module, absPath, bytes) {
  var FS = Module.FS || (typeof FS !== "undefined" ? FS : null);
  if (Module.FS_createDataFile) {
    try {
      Module.FS_createDataFile(absPath, null, bytes, true, true, true);
      return;
    } catch (e) {
      /* fall through — file may already exist */
    }
  }
  if (!FS) throw new Error("no FS");
  var parts = absPath.replace(/^\/+/, "").split("/");
  var parent = "";
  for (var i = 0; i < parts.length - 1; i++) {
    parent += "/" + parts[i];
    try { FS.mkdir(parent); } catch (_) {}
  }
  try { FS.unlink(absPath); } catch (_) {}
  FS.writeFile(absPath, bytes);
}

function pixrEngineBase(Module) {
  try {
    if (Module && Module.locateFile) {
      var probe = Module.locateFile("audio-loader.js", "");
      if (probe) return probe.replace(/audio-loader\.js(\?.*)?$/i, "");
    }
  } catch (_) {}
  try {
    var scripts = document.getElementsByTagName("script");
    for (var i = scripts.length - 1; i >= 0; i--) {
      var src = scripts[i].src || "";
      if (/audio-loader\.js/i.test(src)) {
        return src.replace(/audio-loader\.js(\?.*)?$/i, "");
      }
    }
  } catch (_) {}
  return "/engines/gta3-offline/";
}

function pixrExtrasStatus(Module, t) {
  try { if (Module && Module.setStatus) Module.setStatus(t); } catch (_) {}
  try { console.log("[pixr-extras]", t); } catch (_) {}
  try { if (Module && Module.print) Module.print("INFO: " + t); } catch (_) {}
}

function pixrCutsPresent(Module) {
  try {
    var FS = Module && Module.FS;
    if (!FS) return false;
    FS.stat("/gamefiles/anim/cuts.img");
    FS.stat("/gamefiles/anim/cuts.dir");
    return true;
  } catch (_) {
    return false;
  }
}

/** Resolve when cuts.img + cuts.dir are in MEMFS (or fetch failed). */
window.__pixrEnsureCuts = function (build) {
  if (window.__pixrCutsReady) return window.__pixrCutsReady;
  var Module = window.Module || {};
  if (pixrCutsPresent(Module)) {
    window.__pixrCutsReady = Promise.resolve(true);
    return window.__pixrCutsReady;
  }
  var ver = "?v=" + encodeURIComponent(build || "iii");
  var engineBase = pixrEngineBase(Module);
  var cutsRoot = engineBase + "anim/";
  var status = function (t) { pixrExtrasStatus(Module, t); };
  status("Loading cutscenes…");
  window.__pixrCutsReady = Promise.all(
    ["cuts.dir", "cuts.img"].map(function (name) {
      return fetch(cutsRoot + name + ver).then(function (r) {
        if (!r.ok) throw new Error(name + " " + r.status);
        return r.arrayBuffer();
      }).then(function (buf) {
        pixrWriteFsFile(Module, "/gamefiles/anim/" + name, new Uint8Array(buf));
        status(name + " ready");
      }).catch(function (err) {
        console.warn("cuts skip", name, err);
      });
    })
  ).then(function () {
    return pixrCutsPresent(Module);
  });
  return window.__pixrCutsReady;
};

/* Radio MP3s + cutscene archive — not needed to reach the title menu.
 * Load in the background after the engine is already running. */
window.__pixrLoadDeferredExtras = function (build) {
  if (window.__pixrDeferredExtrasStarted) return;
  window.__pixrDeferredExtrasStarted = true;
  var Module = window.Module || {};
  var ver = "?v=" + encodeURIComponent(build || "iii");
  var status = function (t) { pixrExtrasStatus(Module, t); };
  var engineBase = pixrEngineBase(Module);
  var audioRoot = engineBase + "audio/";

  window.__pixrEnsureCuts(build).then(function (ok) {
    status(ok ? "Background: cutscenes ready" : "Background: cutscenes missing");
  });

  fetch(audioRoot + "manifest.json" + ver).then(function (r) {
    if (!r.ok) throw new Error("manifest " + r.status);
    return r.json();
  }).then(function (files) {
    if (!files || !files.length) {
      status("Background: music empty");
      return;
    }
    var i = 0;
    function step() {
      if (i >= files.length) {
        status("Background: music ready (" + files.length + ")");
        return;
      }
      var name = files[i++];
      /* sound.cache already fetched in the critical path — skip duplicate. */
      if (/^sound\.cache$/i.test(name)) {
        setTimeout(step, 0);
        return;
      }
      if (i === 1 || i === files.length || i % 25 === 0) {
        status("Background: music " + i + "/" + files.length);
      }
      fetch(audioRoot + encodeURIComponent(name) + ver).then(function (r) {
        if (!r.ok) throw new Error(name + " " + r.status);
        return r.arrayBuffer();
      }).then(function (buf) {
        pixrWriteFsFile(Module, "/gamefiles/audio/" + name, new Uint8Array(buf));
        setTimeout(step, 0);
      }).catch(function (err) {
        console.warn("music skip", name, err);
        setTimeout(step, 0);
      });
    }
    step();
  }).catch(function (err) {
    console.error("deferred music", err);
    status("Background: music pack missing");
  });
};

/* Critical path before main(): only the tiny sound.cache so SFX/radio
 * lengths are known. Heavy MP3s + cuts.img start after the engine boots. */
window.__pixrLoadExtras = function (done, build) {
  var Module = window.Module || {};
  var ver = "?v=" + encodeURIComponent(build || "iii");
  var status = function (t) { pixrExtrasStatus(Module, t); };
  var engineBase = pixrEngineBase(Module);
  var audioRoot = engineBase + "audio/";
  var finished = false;
  var finish = function () {
    if (finished) return;
    finished = true;
    status("Boot extras ready");
    if (done) done();
    /* Kick heavy downloads once the run dependency is cleared. */
    setTimeout(function () {
      window.__pixrLoadDeferredExtras(build);
    }, 0);
  };

  status("Loading audio cache…");
  /* Time-box the critical fetch: a stalled connection must release the run
     dependency (boot continues without the cache) instead of freezing the bar. */
  var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  var abortTimer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, 25000) : null;
  fetch(audioRoot + "sound.cache" + ver, ctrl ? { signal: ctrl.signal, cache: "no-cache" } : undefined).then(function (r) {
    if (!r.ok) throw new Error("sound.cache " + r.status);
    return r.arrayBuffer();
  }).then(function (buf) {
    if (abortTimer) clearTimeout(abortTimer);
    pixrWriteFsFile(Module, "/gamefiles/audio/sound.cache", new Uint8Array(buf));
    status("Audio cache ready (" + buf.byteLength + " bytes)");
    finish();
  }).catch(function (err) {
    if (abortTimer) clearTimeout(abortTimer);
    console.warn("sound.cache skip", err);
    status("Audio cache missing — continuing");
    finish();
  });
};

window.installStreamedAudio = function (Module, build) {
  var run = function (done) {
    window.__pixrLoadExtras(done, build);
  };
  Module.loadStreamedAudio = run;
  window.__pixrLoadStreamedAudio = run;
  if (typeof window !== "undefined") {
    window.Module = Module;
  }
};
