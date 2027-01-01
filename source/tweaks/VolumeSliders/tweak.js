// VolumeSliders - horizontal media and ringer sliders on a volume button press (prototype).
const ROWS = [["Media", "Audio/Video"], ["Ringer", "Ringtone"]];
const ROW = 62, TOP = 60;
let on = true, panel = null, stop = null, hideAt = 0;
const debug = (...a) => { if (pref("debug")) log(...a); };
const av = () => cls("AVSystemController").sharedAVSystemController();
const color = name => cls("UIColor")[name]();

// The current volume, or null where this iOS does not let a script read it.
function read(category) {
  try {
    const c = av();
    if (c.respondsToSelector_("volumeForCategory:")) return Number(c.call("volumeForCategory:", category));
  } catch (e) { debug("read", category, String(e)); }
  return null;
}

function build() {
  const dock = views("SBDockView")[0] || views("SBFloatingDockView")[0] || views("SBIconListView")[0];
  if (!dock || !dock.window()) { debug("no home screen window yet"); return null; }
  const width = Math.min(device.width - 32, 360);
  const frame = [(device.width - width) / 2, TOP, width, ROWS.length * ROW + 12];
  const win = cls("UIWindow").alloc().initWithWindowScene_(dock.window().windowScene());
  win.setFrame_(frame);
  win.setWindowLevel_(2100);
  win.setBackgroundColor_(color("blackColor"));
  win.layer().setCornerRadius_(24);
  win.setClipsToBounds_(true);
  whenGone(win, "setHidden:", 1);                  // never leave the panel on screen without the app
  const rows = ROWS.map(([title, category], i) => {
    const label = cls("UILabel").alloc().initWithFrame_([18, 10 + i * ROW, width - 36, 20]);
    label.setText_(title);
    label.setTextColor_(color("whiteColor"));
    win.addSubview_(label);
    const slider = cls("UISlider").alloc().initWithFrame_([18, 34 + i * ROW, width - 36, 31]);
    win.addSubview_(slider);
    return { category, slider, value: 0.5 };
  });
  return { win, rows };
}

function hide() {
  if (stop) { stop(); stop = null; }
  if (panel) panel.win.setHidden_(true);
}

// While the panel is up: apply a slider that moved, then hide when nothing happened for a while.
function tick() {
  for (const row of panel.rows) {
    const value = Number(row.slider.value());
    if (row.slider.isTracking()) hideAt = Date.now() + Number(pref("seconds")) * 1000;
    if (Math.abs(value - row.value) < 0.01) continue;
    row.value = value;
    const ok = av().setVolumeTo_forCategory_(value, row.category);
    debug("set", row.category, value.toFixed(2), "->", ok);
  }
  if (Date.now() > hideAt) hide();
}

function show() {
  if (!on) return;
  try {
    if (!panel) panel = build();
    if (!panel) return;
    for (const row of panel.rows) {
      if (row.slider.isTracking()) continue;
      const now = read(row.category);
      if (now === null) continue;
      row.value = now;
      row.slider.setValue_(now);
    }
    hideAt = Date.now() + Number(pref("seconds")) * 1000;
    panel.win.setHidden_(false);
    if (!stop) stop = every(0.15, () => {
      try { tick(); } catch (e) { debug("tick:", String(e)); hide(); }
    });
  } catch (e) { debug("panel:", String(e)); hide(); }
}

for (const name of ["increaseVolume", "decreaseVolume"]) {
  hook("SBVolumeControl", name, (self, orig) => { orig(); after(0.05, show); });
}
hook("SBVolumeControl", "_presentVolumeHUDWithVolume:", (self, orig, volume) => {
  if (!(on && panel && pref("hidehud"))) orig(volume);
});
onSwitch(state => { on = state; if (!state) hide(); });
debug("VolumeSliders 0.1 ready");
