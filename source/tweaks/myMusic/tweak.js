// myMusic - hold a volume button to control what is playing.
let on = true, both = 0;
const press = { up: 0, down: 0 }, held = { up: false, down: false };
const debug = (...a) => { if (pref("debug")) log(...a); };

// A pill that grows sideways out of the Dynamic Island: a symbol on the left, a short text on the right.
const PILL = { island: 126, width: 250, height: 37, top: 11 };
let pill = null, turn = 0;

function buildPill() {
  const dock = views("SBDockView")[0] || views("SBFloatingDockView")[0] || views("SBIconListView")[0];
  if (!dock || !dock.window()) return null;
  const win = cls("UIWindow").alloc().initWithWindowScene_(dock.window().windowScene());
  win.setFrame_([(device.width - PILL.width) / 2, PILL.top, PILL.width, PILL.height]);
  win.setWindowLevel_(2101);
  win.setBackgroundColor_(cls("UIColor").blackColor());
  win.layer().setCornerRadius_(PILL.height / 2);
  win.setClipsToBounds_(true);
  win.setUserInteractionEnabled_(false);
  whenGone(win, "setHidden:", 1);
  const content = cls("UIView").alloc().initWithFrame_([0, 0, PILL.width, PILL.height]);
  win.addSubview_(content);
  const icon = cls("UIImageView").alloc().initWithFrame_([18, 8, 24, 21]);
  icon.setContentMode_(1);
  content.addSubview_(icon);
  const text = cls("UILabel").alloc().initWithFrame_([PILL.width - 70, 8, 52, 21]);
  text.setTextAlignment_(2);
  text.setFont_(cls("UIFont").monospacedDigitSystemFontOfSize_weight_(15, 0.4));
  content.addSubview_(text);
  return { win, content, icon, text };
}

function spring(layer, path, from, to) {
  const a = cls("CASpringAnimation").animationWithKeyPath_(path);
  a.setFromValue_(from);
  a.setToValue_(to);
  a.setStiffness_(300);
  a.setDamping_(24);
  a.setDuration_(a.settlingDuration());
  a.setFillMode_("both");
  a.setRemovedOnCompletion_(false);
  layer.addAnimation_forKey_(a, path);
}

function showPill(symbol, text, color, seconds) {
  if (!pill) pill = buildPill();
  if (!pill) return;
  const tint = cls("UIColor")[color]();
  pill.icon.setImage_(cls("UIImage").systemImageNamed_(symbol));
  pill.icon.setTintColor_(tint);
  pill.text.setText_(text);
  pill.text.setTextColor_(tint);
  pill.win.setHidden_(false);
  const small = PILL.island / PILL.width;
  spring(pill.win.layer(), "transform.scale.x", small, 1);
  spring(pill.content.layer(), "opacity", 0, 1);
  const mine = ++turn;
  after(seconds, () => {
    if (mine !== turn) return;
    spring(pill.win.layer(), "transform.scale.x", 1, small);
    spring(pill.content.layer(), "opacity", 1, 0);
    after(0.4, () => { if (mine === turn) pill.win.setHidden_(true); });
  });
}

function hidePill() {
  turn++;
  if (pill) pill.win.setHidden_(true);
}

function haptic() {
  try { cls("UIImpactFeedbackGenerator").alloc().initWithStyle_(1).impactOccurred(); }
  catch (e) { debug("haptic:", String(e)); }
}

const SYMBOLS = { "Next track": "forward.fill", "Previous track": "backward.fill", "Play/Pause": "playpause.fill" };
function feedback(action) {
  try {
    if (pref("vibrate")) haptic();
    if (pref("animation")) showPill(SYMBOLS[action], "", "whiteColor", 1.2);
  } catch (e) { debug("feedback:", String(e)); hidePill(); }
}

// Tells islandVolume what the button is doing, so its panel stays out of the way of a hold.
function tell(holding, fired, volume) {
  try {
    const note = JSON.stringify({ t: Date.now(), holding, fired, volume });
    cls("NSUserDefaults").standardUserDefaults().setObject_forKey_(note, "gohu.mymusic.press");
  } catch (e) { debug("tell:", String(e)); }
}

function media(action) {
  const m = cls("SBMediaController").sharedInstance();
  if (action === "Play/Pause") return m.togglePlayPauseForEventSource_(0);
  return m.changeTrack_eventSource_(action === "Next track" ? 1 : -1, 0);
}

// The media volume before the press, so a hold does not leave it changed.
function mediaVolume() {
  try { return Number(cls("AVAudioSession").sharedInstance().outputVolume()); }
  catch (e) { debug("volume:", String(e)); return null; }
}
function restore(volume) {
  if (volume === null) return;
  try { cls("AVSystemController").sharedAVSystemController().setVolumeTo_forCategory_(volume, "Audio/Video"); }
  catch (e) { debug("restore:", String(e)); }
}

const saved = { up: null, down: null }, fired = { up: false, down: false };

function down(side, self, upName) {
  held[side] = true;
  const mine = ++press[side];
  fired[side] = false;
  // Both buttons together are an iOS shortcut (screenshot, power off): leave them alone.
  if (held.up && held.down) { both++; return; }
  const action = pref(side);
  // Without a release event a short press would count as a hold.
  if (!on || action === "Nothing" || !self.respondsToSelector_(upName)) return;
  saved[side] = mediaVolume();
  const combo = both;
  tell(true, false, saved[side]);
  after(Number(pref("seconds")), () => {
    if (!on || !held[side] || mine !== press[side] || combo !== both) return;
    fired[side] = true;
    tell(true, true, saved[side]);
    try {
      const done = media(action);
      debug("hold", side, action, "->", done);
      if (done !== false) feedback(action);
    } catch (e) { debug("media:", String(e)); }
    restore(saved[side]);
  });
}

function up(side) {
  held[side] = false;
  press[side]++;
  // iOS may have kept raising or lowering the volume while the button was down.
  if (fired[side]) restore(saved[side]);
  tell(false, fired[side], saved[side]);
  fired[side] = false;
}

// What the press object of SBVolumeHardwareButton says: "down", "up" or null (cannot tell).
function phaseOf(event) {
  try {
    if (!event) return null;
    let phase = null;
    if (event.respondsToSelector_("state")) {           // a gesture recognizer
      const s = Number(event.state());
      return s === 1 ? "down" : s >= 3 ? "up" : null;
    }
    if (event.respondsToSelector_("phase")) phase = Number(event.phase());
    else if (event.respondsToSelector_("allPresses")) phase = Number(event.allPresses().anyObject().phase());
    return phase === 0 ? "down" : phase === 3 || phase === 4 ? "up" : null;
  } catch (e) { debug("phase:", String(e)); return null; }
}

// Both ways into a press may fire for the same one: the second is ignored.
const since = { up: 0, down: 0 };
function pressDown(side, self, upName) {
  if (held[side] && Date.now() - since[side] < 150) return;
  since[side] = Date.now();
  down(side, self, upName);
}
function pressUp(side) { if (held[side]) up(side); }

for (const [side, name] of [["up", "volumeIncreasePress"], ["down", "volumeDecreasePress"]]) {
  hook("SBVolumeHardwareButtonActions", name + "DownWithModifiers:", (self, orig, modifiers) => {
    try { debug("actions down", side); pressDown(side, self, name + "Up"); } catch (e) { debug("down:", String(e)); }
    orig(modifiers);
  });
  hook("SBVolumeHardwareButtonActions", name + "Up", (self, orig) => {
    orig();
    debug("actions up", side);
    pressUp(side);
  });
  hook("SBVolumeHardwareButton", name + ":", (self, orig, event) => {
    try {
      const phase = phaseOf(event);
      debug("button", side, String(phase), event ? String(event.description()).slice(0, 160) : "no event");
      // the release arrives through this same method, so it counts as the "up" one
      if (phase === "down") pressDown(side, self, name + ":");
      else if (phase === "up") pressUp(side);
    } catch (e) { debug("button:", String(e)); }
    orig(event);
  });
}

// Which of these this iOS has, for the log.
for (const name of ["SBVolumeHardwareButton", "SBVolumeHardwareButtonActions"]) {
  try {
    const c = cls(name);
    if (!c) { debug("[DUMP]", name, "missing"); continue; }
    for (const line of String(c._shortMethodDescription()).split("\n"))
      if (/volume/i.test(line)) debug("[DUMP]", name, line.trim().slice(0, 160));
  } catch (e) { debug("[DUMP]", name, String(e)); }
}
onSwitch(state => { on = state; if (!state) hidePill(); });
debug("myMusic 0.4 ready");
