// myMusic - hold a volume button to control what is playing.
let on = true;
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
    if (pref("animation")) showPill(SYMBOLS[action], "", "whiteColor", 1.2);
  } catch (e) { debug("feedback:", String(e)); hidePill(); }
}

// Tells islandVolume what the button is doing, so its panel stays out of the way of a hold.
function tell(holding, fired) {
  try {
    const note = JSON.stringify({ t: Date.now(), holding, fired, volume: null });
    cls("NSUserDefaults").standardUserDefaults().setObject_forKey_(note, "gohu.mymusic.press");
  } catch (e) { debug("tell:", String(e)); }
}

function media(action) {
  const m = cls("SBMediaController").sharedInstance();
  if (action === "Play/Pause") return m.togglePlayPauseForEventSource_(0);
  return m.changeTrack_eventSource_(action === "Next track" ? 1 : -1, 0);
}

// With nothing to control, the buttons work as usual.
function hasMedia() {
  try {
    const m = cls("SBMediaController").sharedInstance();
    if (m.respondsToSelector_("hasTrack")) return !!m.hasTrack();
    return !!m.nowPlayingApplication();
  } catch (e) { debug("media:", String(e)); return false; }
}

// What is playing, to see in the log whether a command really changed it.
function nowPlaying() {
  try {
    const m = cls("SBMediaController").sharedInstance();
    for (const name of ["nowPlayingTitle", "_nowPlayingTitle"]) {
      if (m.respondsToSelector_(name)) return String(m.call(name));
    }
    return "playing " + String(m.respondsToSelector_("isPlaying") ? m.isPlaying() : "?");
  } catch (e) { return String(e); }
}

function run(side, action) {
  try {
    const before = nowPlaying();
    const done = media(action);
    debug(action, "->", done, "| before:", before);
    if (done !== false) feedback(action);
    after(1.5, () => debug("1.5s later:", nowPlaying()));
  } catch (e) { debug("media:", String(e)); }
}

// The button being held back: iOS has not been told about it yet.
const press = { up: null, down: null };
let count = 0;

// Returns true when the press is kept from iOS until we know whether it is a hold.
function down(side, modifiers) {
  press[side] = null;
  const other = press[side === "up" ? "down" : "up"];
  const action = pref(side);
  if (!on || other || action === "Nothing" || !hasMedia()) return false;
  const mine = { id: ++count, modifiers, fired: false, start: Date.now() };
  press[side] = mine;
  tell(true, false);
  after(Number(pref("seconds")), () => {
    if (!on || press[side] !== mine) return;
    // Only vibrate here: the command goes out on release, which iOS does not undo.
    mine.fired = true;
    mine.action = action;
    tell(true, true);
    if (pref("vibrate")) haptic();
    debug("held", side, "- release to", action);
  });
  return true;
}

for (const [side, name, increase] of [["up", "volumeIncreasePress", true], ["down", "volumeDecreasePress", false]]) {
  hook("SBVolumeHardwareButtonActions", name + "DownWithModifiers:", (self, orig, modifiers) => {
    let kept = false;
    try { kept = down(side, modifiers); } catch (e) { debug("down:", String(e)); }
    if (!kept) orig(modifiers);
  });
  hook("SBVolumeHardwareButtonActions", name + "Up", (self, orig) => {
    const mine = press[side];
    press[side] = null;
    if (mine) {
      debug("released", side, "after", ((Date.now() - mine.start) / 1000).toFixed(2) + "s", mine.fired ? "(hold)" : "(click)");
      tell(false, mine.fired);
      // A click: hand it to iOS now, so the volume moves one step as usual.
      if (!mine.fired) {
        try { self._handleVolumeButtonDownForIncrease_modifiers_(increase, mine.modifiers); }
        catch (e) { debug("replay:", String(e)); }
      }
    }
    orig();
    if (mine && mine.fired && on) after(0.05, () => run(side, mine.action));
  });
}
onSwitch(state => { on = state; if (!state) { press.up = press.down = null; hidePill(); } });
debug("myMusic 0.6 ready");

// Lists what SpringBoard can tell about the music, for the log.
try {
  if (pref("debug")) {
    for (const line of String(cls("SBMediaController")._shortMethodDescription()).split("\n"))
      if (/track|title|nowplayinginfo|isplaying|changetrack/i.test(line)) log("[DUMP]", line.trim().slice(0, 160));
  }
} catch (e) { debug("[DUMP]", String(e)); }
