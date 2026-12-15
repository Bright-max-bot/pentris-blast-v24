//# 02b-event.js - Limited-time SANDFALL event: time window, equipped skin, countdown, theme switch
/* ==========================================================================
   While the event is active: the event skin (Dune Wraith) is equipped, the menu and game board take the wasteland theme, and a
   countdown shows on the menu. The player's saved skin, settings, scores and progress are never changed; when the event ends
   the saved skin is used again automatically. Dates come from public/event-config.js.
   ========================================================================== */
const EVENT_SKIN = 'dunewraith';
const eventCfg = () => {
  const c = (typeof window !== 'undefined' && window.PB_EVENT) || {};
  const s = Date.parse(c.start || ''), e = Date.parse(c.end || '');
  return { name: String(c.name || 'SANDFALL').slice(0, 24), start: isNaN(s) ? 0 : s, end: isNaN(e) ? 0 : e };
};
function eventActive(now) {
  const c = eventCfg(), t = now === undefined ? Date.now() : now;
  return c.end > 0 && t >= c.start && t < c.end;
}
/** The skin to use right now: the event skin while the event runs, otherwise the saved choice. */
const effectiveSkin = saved => (eventActive() ? EVENT_SKIN : saved);
/** Formats the time left as "3d 04:12:09" (or "04:12:09" under a day). */
function eventLeft(now) {
  const ms = Math.max(0, eventCfg().end - (now === undefined ? Date.now() : now)), s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, p = n => String(n).padStart(2, '0');
  return (d ? d + 'd ' : '') + p(h) + ':' + p(m) + ':' + p(x);
}
let eventWasOn = null;
/** Runs at start and every 15 seconds. Switches the skin, theme and banner when the event starts or ends. */
function eventTick() {
  const on = eventActive(), cfg = eventCfg();
  const banner = $('eventBanner');
  if (banner) {
    banner.hidden = !on;
    if (on) { $('eventTitle').textContent = cfg.name + ' - limited-time event'; $('eventTime').textContent = 'Ends in ' + eventLeft(); }
  }
  if (on === eventWasOn) return;                          // nothing changed: no work
  eventWasOn = on;
  if (skin !== effectiveSkin(prog.skin)) { skin = effectiveSkin(prog.skin); if (typeof layout === 'function') layout(); }
  document.body.classList.toggle('event-on', on);
  if (typeof applyLook === 'function') applyLook();
  if (typeof toast === 'function' && eventWasOn !== null) toast(on ? cfg.name + ' has started: the wasteland theme and skin are on' : cfg.name + ' has ended: your skin is back');
}
setInterval(() => { if (typeof prog !== 'undefined') eventTick(); }, 15000);
