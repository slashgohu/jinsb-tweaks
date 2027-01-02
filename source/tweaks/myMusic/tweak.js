// myMusic - hold a volume button to control what is playing.
let on = true, both = 0;
const press = { up: 0, down: 0 }, held = { up: false, down: false };
const debug = (...a) => { if (pref("debug")) log(...a); };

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
  after(Number(pref("seconds")), () => {
    if (!on || !held[side] || mine !== press[side] || combo !== both) return;
    fired[side] = true;
    try { debug("hold", side, action, "->", media(action)); }
    catch (e) { debug("media:", String(e)); }
    restore(saved[side]);
  });
}

function up(side) {
  held[side] = false;
  press[side]++;
  // iOS may have kept raising or lowering the volume while the button was down.
  if (fired[side]) restore(saved[side]);
  fired[side] = false;
}

for (const [side, name] of [["up", "volumeIncreasePress"], ["down", "volumeDecreasePress"]]) {
  hook("SBVolumeHardwareButtonActions", name + "DownWithModifiers:", (self, orig, modifiers) => {
    try { down(side, self, name + "Up"); } catch (e) { debug("down:", String(e)); }
    orig(modifiers);
  });
  hook("SBVolumeHardwareButtonActions", name + "Up", (self, orig) => {
    orig();
    up(side);
  });
}
onSwitch(state => { on = state; });
debug("myMusic 0.1 ready");
