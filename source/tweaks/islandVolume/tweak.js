// islandVolume - media and ringer sliders that grow out of the Dynamic Island.
const ROWS = [["Audio/Video", "speaker.fill"], ["Ringtone", "bell.fill"]];
const ISLAND = { width: 126, height: 37, top: 11 };
const HEIGHT = 148;
const latest = {};          // last volume iOS itself reported, per category
let on = true, panel = null, stop = null, hideAt = 0, open = false, turn = 0;
const debug = (...a) => { if (pref("debug")) log(...a); };
const av = () => cls("AVSystemController").sharedAVSystemController();
const color = (white, alpha) => cls("UIColor").colorWithWhite_alpha_(white, alpha);
const symbol = name => cls("UIImage").systemImageNamed_(name);

// The current volume, or null where this iOS does not let a script read it.
function read(category) {
  if (category in latest) return latest[category];
  try {
    if (category === "Audio/Video") {
      const control = cls("SBVolumeControl").sharedInstance();
      if (control.respondsToSelector_("_effectiveVolume")) return Number(control.call("_effectiveVolume"));
    }
    if (category === "Audio/Video") {
      const session = cls("AVAudioSession").sharedInstance();
      if (session.respondsToSelector_("outputVolume")) return Number(session.outputVolume());
    }
    const c = av();
    if (c.respondsToSelector_("volumeForCategory:")) return Number(c.call("volumeForCategory:", category));
  } catch (e) { debug("read", category, String(e)); }
  return null;
}

function build() {
  const dock = views("SBDockView")[0] || views("SBFloatingDockView")[0] || views("SBIconListView")[0];
  if (!dock || !dock.window()) { debug("no home screen window yet"); return null; }
  const width = device.width - 22;
  const win = cls("UIWindow").alloc().initWithWindowScene_(dock.window().windowScene());
  win.setFrame_([11, ISLAND.top, width, HEIGHT]);
  win.setWindowLevel_(2100);
  win.setBackgroundColor_(color(0, 1));
  win.layer().setCornerRadius_(44);
  win.setClipsToBounds_(true);
  whenGone(win, "setHidden:", 1);                  // never leave the panel on screen without the app
  const content = cls("UIView").alloc().initWithFrame_([0, 0, width, HEIGHT]);
  win.addSubview_(content);
  const rows = ROWS.map(([category, icon], i) => {
    const y = 50 + i * 44;
    const image = cls("UIImageView").alloc().initWithFrame_([24, y + 6, 22, 20]);
    image.setImage_(symbol(icon));
    image.setContentMode_(1);
    image.setTintColor_(color(1, 1));
    content.addSubview_(image);
    const slider = cls("UISlider").alloc().initWithFrame_([58, y, width - 128, 32]);
    slider.setMinimumTrackTintColor_(color(1, 1));
    slider.setMaximumTrackTintColor_(color(1, 0.22));
    content.addSubview_(slider);
    const percent = cls("UILabel").alloc().initWithFrame_([width - 62, y + 6, 40, 20]);
    percent.setTextColor_(color(1, 0.6));
    percent.setFont_(cls("UIFont").monospacedDigitSystemFontOfSize_weight_(13, 0.3));
    percent.setTextAlignment_(2);
    content.addSubview_(percent);
    return { category, slider, percent, value: 0.5, known: 0.5 };
  });
  return { win, content, rows, width };
}

// Core Animation runs these by itself, so they stay smooth however slowly the script runs.
function spring(layer, path, from, to, key) {
  const a = cls("CASpringAnimation").animationWithKeyPath_(path);
  a.setFromValue_(from);
  a.setToValue_(to);
  a.setMass_(1);
  a.setStiffness_(280);
  a.setDamping_(25);
  a.setDuration_(a.settlingDuration());
  a.setFillMode_("both");
  a.setRemovedOnCompletion_(false);
  layer.addAnimation_forKey_(a, key);
}

// 0 = the size of the island, 1 = the open panel.
function animate(show) {
  const layer = panel.win.layer();
  const shut = [
    ["transform.scale.x", ISLAND.width / panel.width, 1],
    ["transform.scale.y", ISLAND.height / HEIGHT, 1],
    ["transform.translation.y", (ISLAND.height - HEIGHT) / 2, 0],
  ];
  for (const [path, small, big] of shut) spring(layer, path, show ? small : big, show ? big : small, path);
  spring(panel.content.layer(), "opacity", show ? 0 : 1, show ? 1 : 0, "fade");
}

function remove() {
  if (stop) { stop(); stop = null; }
  open = false;
  turn++;
  if (panel) panel.win.setHidden_(true);
}

function close() {
  if (!open) return;
  open = false;
  if (stop) { stop(); stop = null; }
  const mine = ++turn;
  animate(false);
  after(0.4, () => { if (mine === turn) panel.win.setHidden_(true); });
}

function place(row, value) {
  row.slider.setValue_(value);
  row.value = Number(row.slider.value());
  row.known = row.value;
  row.percent.setText_(Math.round(row.value * 100) + "%");
}

// Which of the two volumes the buttons are changing right now.
function buttonCategory() {
  try {
    const name = String(av().attributeForKey_("AVSystemController_AudioCategoryAttribute"));
    return name === "Ringtone" ? "Ringtone" : "Audio/Video";
  } catch (e) { debug("category:", String(e)); return "Audio/Video"; }
}

// iOS hands the new volume to its HUD on each button step: move the matching slider with it.
function pressed(volume) {
  const category = buttonCategory();
  latest[category] = Number(volume);
  debug("buttons", category, Number(volume).toFixed(2));
  if (!panel) return;
  for (const row of panel.rows) {
    if (row.category === category && !row.slider.isTracking()) place(row, latest[category]);
  }
  hideAt = Date.now() + Number(pref("seconds")) * 1000;
}

// A volume is only written while a finger moves (or has just moved) its slider.
function tick() {
  const press = musicPress();
  if (press && press.holding && press.fired) {           // the hold became a music command
    if (press.volume !== null) latest["Audio/Video"] = press.volume;
    close();
    return;
  }
  for (const row of panel.rows) {
    const touching = row.slider.isTracking();
    if (touching) hideAt = Date.now() + Number(pref("seconds")) * 1000;
    const value = Number(row.slider.value());
    const moved = Math.abs(value - row.value) >= 0.01;
    if (moved && (touching || row.touched)) {
      row.value = row.known = latest[row.category] = value;
      row.percent.setText_(Math.round(value * 100) + "%");
      av().setVolumeTo_forCategory_(value, row.category);
    }
    row.touched = touching;
  }
  if (Date.now() > hideAt) close();
}

// What myMusic last said about the buttons (nothing if it is not installed or the note is old).
function musicPress() {
  try {
    const note = cls("NSUserDefaults").standardUserDefaults().stringForKey_("gohu.mymusic.press");
    const press = note ? JSON.parse(String(note)) : null;
    return press && Date.now() - press.t < 5000 ? press : null;
  } catch (e) { debug("music:", String(e)); return null; }
}

// While a button is held for myMusic, wait: open only if it turns out to be a short press.
let waiting = false;
function buttonShow() {
  const press = musicPress();
  if (open || !press) return show();
  if (waiting) return;
  waiting = true;
  const check = () => {
    const now = musicPress();
    if (now && now.fired) {
      waiting = false;
      if (now.volume !== null) latest["Audio/Video"] = now.volume;
    } else if (now && now.holding) {
      after(0.1, check);
    } else {
      waiting = false;
      show();
    }
  };
  check();
}

function show() {
  if (!on) return;
  try {
    if (!panel) panel = build();
    if (!panel) return;
    for (const row of panel.rows) {
      if (row.slider.isTracking()) continue;
      const now = read(row.category);
      if (!open) debug("read", row.category, String(now));
      place(row, now === null ? row.known : now);
    }
    hideAt = Date.now() + Number(pref("seconds")) * 1000;
    if (open) return;
    open = true;
    turn++;
    panel.win.setHidden_(false);
    animate(true);
    stop = every(0.1, () => {
      try { tick(); } catch (e) { debug("tick:", String(e)); remove(); }
    });
  } catch (e) { debug("panel:", String(e)); remove(); }
}

for (const name of ["increaseVolume", "decreaseVolume"]) {
  hook("SBVolumeControl", name, (self, orig) => { orig(); after(0.02, buttonShow); });
}
hook("SBVolumeControl", "_presentVolumeHUDWithVolume:", (self, orig, volume) => {
  if (!(on && panel && pref("hidehud"))) orig(volume);
  if (on) try { pressed(volume); } catch (e) { debug("buttons:", String(e)); }
});
onSwitch(state => { on = state; if (!state) remove(); });
debug("islandVolume 0.5 ready");
