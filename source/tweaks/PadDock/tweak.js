// PadDock - iPad-style floating dock on the iPhone (experimental).
let on = true, atria = false, fitted = "";
const apps = () => Math.round(Number(pref("apps")));
const recents = () => Math.round(Number(pref("recents")));
const debug = (...a) => { if (pref("debug")) log(...a); };

const supported = always("+SBFloatingDockController", "isFloatingDockSupported", 1);
hook("SBFloatingDockDefaults", "recentsEnabled", (self, orig) => on ? recents() > 0 : orig());
hook("SBFloatingDockDefaults", "appLibraryEnabled", (self, orig) => on ? !!pref("library") : orig());
hook("SBFloatingDockSuggestionsViewController", "maxNumberOfIcons", (self, orig) => on ? recents() : orig());

// Room for more apps. The dock's model is only ever sized to hold at least the icons already in it.
function resize(list) {
  // Atria lays out the dock itself. Two tweaks resizing it keep undoing each other, so leave the size to Atria.
  if (list.respondsToSelector_("_atriaEnsureNativeLayout")) {
    if (!atria) { atria = true; debug("Atria is loaded: dock size is set in Atria (Dock > Columns)"); }
    return;
  }
  const layout = list.layout(), model = list.model();
  if (!layout || !model) return;
  const count = Math.max(on ? apps() : 4, Number(model.numberOfIcons()));
  const config = layout.layoutConfiguration();
  let changed = false;
  if (config && config.numberOfPortraitRows() === 1 && config.numberOfPortraitColumns() !== count) {
    config.setNumberOfPortraitColumns_(count); changed = true;
  }
  if (Number(model.maxNumberOfIcons()) !== count && model.respondsToSelector_("changeGridSize:options:")) {
    model.call("changeGridSize:options:", [count, 1], 0); changed = true;
  }
  if (changed) { list.setIconsNeedLayout(); list.layoutIconsNow(); debug("dock resized to", count); }
}

// Shrinks the icons when they are closer together than they are wide, so they do not pile up.
function fit(list) {
  const icons = list.subviews().filter(v => v.respondsToSelector_("iconImageSize") && !v.isHidden());
  if (icons.length < 2) return;
  const xs = icons.map(v => v.center()[0]).sort((a, b) => a - b);
  const pitch = Math.min(...xs.slice(1).map((x, i) => x - xs[i]).filter(d => d > 1));
  const width = icons[0].bounds()[2];
  if (!isFinite(pitch) || !width) return;
  const scale = on ? Math.max(0.5, Math.min(1, pitch * 0.9 / width)) : 1;
  for (const icon of icons) {
    icon.setTransform_([scale, 0, 0, scale, 0, 0]);
  }
  const note = "icons " + icons.length + ", width " + Math.round(width) + ", apart " + Math.round(pitch) + ", scale " + scale.toFixed(2);
  if (note !== fitted) { fitted = note; debug(note); }
}

let last = "";
function apply() {
  const docks = views("SBFloatingDockView"), lists = views("SBFloatingDockIconListView");
  const state = docks.length + " floating dock(s), " + lists.length + " icon list(s)";
  if (state !== last) { last = state; debug(state); }
  for (const list of lists) {
    try { resize(list); } catch (e) { debug("resize:", String(e)); }
    try { fit(list); } catch (e) { debug("fit:", String(e)); }
  }
  for (const dock of docks) {
    try {
      const line = dock.respondsToSelector_("dividerView") ? dock.dividerView() : null;
      if (!line) continue;
      const hide = on && !pref("divider");
      whenGone(line, "setHidden:", 0);
      line.setHidden_(hide);
    } catch (e) { debug("divider:", String(e)); }
  }
}

// What iOS 27 offers for the dock, for the next version.
function dump() {
  for (const name of ["SBFloatingDockController", "SBFloatingDockViewController", "SBFloatingDockView",
      "SBFloatingDockSuggestionsModel", "SBFloatingDockSuggestionsViewController", "SBFloatingDockIconListView",
      "SBDockSuggestionsIconListView", "SBIconController", "SBHIconManager", "SBWindowScene"]) {
    const c = cls(name);
    if (!c) { log("[DUMP]", name, "missing"); continue; }
    const wanted = /^SBFloatingDock|^SBDockSugg/.test(name) ? /init|max|recent|librar|divider|support|present/i : /floatingdock/i;
    for (const line of String(c._shortMethodDescription()).split("\n"))
      if (wanted.test(line)) log("[DUMP]", name, line.trim());
  }
}

apply();
if (pref("debug")) after(2, dump);
every(2, apply);
onPrefs(apply);
onSwitch(state => { on = state; if (supported) supported(state); apply(); });
