// NoBetaBanner - blocks the "new iOS update available" alert on iOS betas.
// The alert is a UIAlertController in an SBAlertItemWindow; its text is only reliable there.

// English and Portuguese texts of the alert.
const PATTERNS = [
  /new (iOS|iPadOS) update is (now )?available/i,
  /update from the (iOS|iPadOS).*beta/i,
  /(nova )?atualiza[cç][aã]o d[oe] (iOS|iPadOS).*dispon[ií]vel/i,
];

const read = (obj, name) => {
  try {
    if (!obj || !obj.respondsToSelector_(name)) return "";
    return String(obj[name]() || "");
  } catch (e) { return ""; }
};

const isUpdateAlert = alert => {
  const text = read(alert, "title") + " " + read(alert, "message");
  return PATTERNS.some(r => r.test(text));
};

// Only acts when there is a single button ("Close"), so no other action is ever chosen.
const onlyButton = alert => {
  try {
    const actions = alert.actions();
    return actions.length === 1 && alert.respondsToSelector_("_dismissWithAction:") ? actions[0] : null;
  } catch (e) { return null; }
};

const hidden = () => pref("modo") !== "Auto-close";

const windowOf = alert => {
  try { return alert.view().window(); } catch (e) { return null; }
};
const setAlpha = (obj, value) => {
  try { if (obj) obj.setAlpha_(value); } catch (e) {}
};

// "Hide": makes the alert and its window (dimmed background included) invisible.
// Any other alert gets a visible window again.
const prepare = alert => {
  const win = windowOf(alert);
  const hide = pref("enabled") && hidden() && isUpdateAlert(alert) && onlyButton(alert);
  if (hide) {
    setAlpha(alert.view(), 0);
    setAlpha(win, 0);
  } else {
    setAlpha(win, 1);
  }
};

hook("UIAlertController", "viewWillAppear:", (self, orig, animated) => {
  orig(animated);
  prepare(self);
});

// Once it has appeared: press the close button.
hook("UIAlertController", "viewDidAppear:", (self, orig, animated) => {
  orig(animated);
  prepare(self);
  if (!pref("enabled") || !isUpdateAlert(self)) return;
  const button = onlyButton(self);
  if (pref("debug")) log("update alert:", button ? "closing (" + pref("modo") + ")" : "no single button, left on screen");
  if (!button) return;
  const win = windowOf(self);
  after(0.05, () => {
    try { self.call("_dismissWithAction:", button); }
    catch (e) { log("could not close it:", String(e)); }
  });
  // Restore the window; if the alert did not close, show it again so it cannot block touches.
  after(1.5, () => {
    setAlpha(win, 1);
    if (windowOf(self)) setAlpha(self.view(), 1);
  });
});

// Logs the kind of alert, to block it before it is created some day.
hook("SBAlertItemsController", "activateAlertItem:", (self, orig, item) => {
  if (pref("debug")) log("alert created:", String(item.description()).split(/[:;]/)[0]);
  orig(item);
});

log("NoBetaBanner 1.4 running on iOS", device.system);
