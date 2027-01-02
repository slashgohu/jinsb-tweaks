// islandBattery - battery level out of the Dynamic Island when the charger is connected.
let on = true, last = null;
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

// UIDeviceBatteryState: 1 unplugged, 2 charging, 3 full.
function check() {
  if (!on) return;
  const battery = cls("UIDevice").currentDevice();
  battery.setBatteryMonitoringEnabled_(true);
  const state = Number(battery.batteryState());
  if (state === 0) return;
  const plugged = state !== 1;
  const changed = last !== null && plugged !== last;
  last = plugged;
  if (!changed || (!plugged && !pref("unplug"))) return;
  const level = Math.round(Number(battery.batteryLevel()) * 100);
  debug(plugged ? "plugged in" : "unplugged", level + "%");
  if (pref("vibrate")) haptic();
  const color = plugged ? "systemGreenColor" : level <= 20 ? "systemRedColor" : "whiteColor";
  showPill(plugged ? "bolt.fill" : "battery.100", level + "%", color, Number(pref("seconds")));
}

function safeCheck() {
  try { check(); } catch (e) { debug("check:", String(e)); hidePill(); }
}
safeCheck();
every(1, safeCheck);
onSwitch(state => { on = state; last = null; if (!state) hidePill(); });
debug("islandBattery 0.1 ready");
