const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function setup(response = { ok: true, outcome: 'recorded', message: 'Shared' }, wakeLock) {
  const elements = Object.fromEntries(['gps-form', 'gps-auto', 'gps-stop', 'gps-indicator', 'gps-status', 'gps-btn', 'gps-awake-note', 'gps-stale'].map(id => [id, {
    action: '/Driver/Trip?handler=PostLocation', checked: false, hidden: true, handlers: {},
    addEventListener(name, fn) { this.handlers[name] = fn; }
  }]));
  let tick, onPosition, onError, clears = 0, calls = 0, watches = 0;
  let now = Date.now(), freshPosition;
  const events = {};
  const windowEvents = {};
  const stored = new Map();
  elements['gps-form'].dataset = { trip: '23' };
  const document = {
    getElementById: id => elements[id], visibilityState: 'visible',
    addEventListener(name, fn) { events[name] = fn; }
  };
  const context = {
    document,
    navigator: { wakeLock, geolocation: {
      watchPosition(position, error) { watches++; onPosition = position; onError = error; return 1; },
      getCurrentPosition(position) { freshPosition = position; },
      clearWatch() { clears++; }
    } },
    setInterval(fn, ms) { assert.equal(ms, 10000); tick = fn; return 1; }, clearInterval() { tick = null; },
    setTimeout() { return 1; }, clearTimeout() {}, AbortController,
    FormData: class { set() {} },
    fetch: async () => { calls++; if (response.error) throw response.error; return { redirected: response.redirected, ok: response.ok, status: response.status ?? 200, json: async () => ({ message: response.message, outcome: response.outcome }) }; },
    window: { addEventListener(name, fn) { windowEvents[name] = fn; } }, Date: { now: () => now },
    sessionStorage: { getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value),
      removeItem: key => stored.delete(key) }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../wwwroot/js/driver-location.js'), 'utf8'), context);
  return {
    elements, enable() { elements['gps-auto'].checked = true; elements['gps-auto'].handlers.change(); },
    position(age = 0) { onPosition({ timestamp: now - age, coords: { latitude: -29, longitude: 31 } }); },
    async tick() { tick(); await new Promise(resolve => setImmediate(resolve)); },
    time(ms) { now += ms; },
    visibility(state) { document.visibilityState = state; events.visibilitychange(); },
    fresh(age = 0) { freshPosition({ timestamp: now - age, coords: { latitude: -29, longitude: 31 } }); },
    stop() { elements['gps-stop'].handlers.click(); }, pagehide() { windowEvents.pagehide(); }, failure() { onError({ message: 'Denied' }); },
    leave(method, trip) {
      windowEvents['hopon:page-leave']({ detail: { method, nextPage: { querySelector: () => ({ dataset: { trip } }) } } });
    },
    get resumeTrip() { return stored.get('hopon-sharing-postback'); },
    get calls() { return calls; }, get clears() { return clears; }, get watches() { return watches; }, get timer() { return tick; }
  };
}

test('starts off, posts on ten-second tick, and stop clears watch and timer', async () => {
  const f = setup(); assert.equal(f.watches, 0); assert.equal(f.calls, 0);
  f.enable(); assert.equal(f.watches, 1); assert.equal(f.elements['gps-indicator'].hidden, false);
  f.position(); await f.tick(); assert.equal(f.calls, 1);
  f.stop(); assert.equal(f.clears, 1); assert.equal(f.timer, null);
  assert.equal(f.elements['gps-auto'].checked, false); assert.equal(f.elements['gps-indicator'].hidden, true);
});
test('stale fixes are not posted', async () => {
  const f = setup(); f.enable(); f.position(31000); await f.tick(); assert.equal(f.calls, 0);
});
test('429 shows friendly message and keeps sharing', async () => {
  const f = setup({ ok: false, status: 429, outcome: 'throttled', message: 'Please wait a few seconds.' }); f.enable(); f.position(); await f.tick();
  assert.equal(f.elements['gps-status'].textContent, 'Please wait a few seconds.'); assert.equal(f.elements['gps-auto'].checked, true);
});
test('an implausible GPS fix is skipped and the next fix is sent', async () => {
  const response = { ok: false, status: 400, outcome: 'implausible', message: 'GPS jumped too far.' };
  const f = setup(response); f.enable(); f.position(); await f.tick();
  assert.equal(f.elements['gps-status'].textContent, response.message);
  assert.equal(f.elements['gps-auto'].checked, true);
  Object.assign(response, { ok: true, status: 200, outcome: 'recorded', message: 'Shared' });
  f.position(); await f.tick(); assert.equal(f.calls, 2);
  assert.equal(f.elements['gps-status'].textContent, 'Shared');
});
test('a rejected assignment stops automatic sharing', async () => {
  const f = setup({ ok: false, status: 404, outcome: 'rejected', message: 'Choose an active trip.' }); f.enable(); f.position(); await f.tick();
  assert.equal(f.elements['gps-status'].textContent, 'Choose an active trip.'); assert.equal(f.timer, null);
});
test('navigation and permission failure clear watch and timer', () => {
  const f = setup(); f.enable(); f.pagehide(); assert.equal(f.clears, 1); assert.equal(f.timer, null);
  f.enable(); f.failure(); assert.equal(f.clears, 2); assert.equal(f.timer, null); assert.match(f.elements['gps-status'].textContent, /Denied/);
});

test('in-place navigation clears GPS and only a same-trip POST carries sharing consent', () => {
  for (const [method, trip, resumeTrip] of [['GET', '23', undefined], ['POST', '24', undefined], ['POST', '23', '23']]) {
    const f = setup();
    f.enable();
    f.leave(method, trip);
    assert.equal(f.timer, null);
    assert.equal(f.clears, 1);
    assert.equal(f.resumeTrip, resumeTrip);
  }
});

const flush = () => new Promise(resolve => setImmediate(resolve));
function screenLock() {
  return {
    released: false,
    addEventListener(_, fn) { this.onrelease = fn; },
    async release() { this.released = true; this.onrelease?.(); }
  };
}

test('wake lock follows sharing and visibility, and a fresh fix is sent immediately on return', async () => {
  const locks = [];
  const f = setup(undefined, { async request(kind) {
    assert.equal(kind, 'screen');
    const lock = screenLock(); locks.push(lock); return lock;
  } });
  f.enable(); await flush();
  assert.equal(locks.length, 1); assert.equal(f.elements['gps-awake-note'].hidden, true);
  f.visibility('hidden'); assert.equal(locks[0].released, true);
  f.time(65000); f.visibility('visible'); await flush();
  assert.equal(locks.length, 2); assert.equal(f.elements['gps-stale'].hidden, false);
  f.position(1000); assert.equal(f.calls, 0);
  f.position(); await flush(); assert.equal(f.calls, 1);
  f.fresh(); await flush(); assert.equal(f.calls, 1);
  assert.equal(f.elements['gps-stale'].hidden, true);
  f.stop(); assert.equal(locks[1].released, true);
  f.visibility('visible'); assert.equal(locks.length, 2);
});

test('a wake lock granted after pagehide is released', async () => {
  let grant;
  const f = setup(undefined, { request: () => new Promise(resolve => { grant = resolve; }) });
  f.enable(); f.pagehide();
  const lock = screenLock(); grant(lock); await flush();
  assert.equal(lock.released, true); assert.equal(f.elements['gps-awake-note'].hidden, true);
});

test('missing wake lock shows instructions and a minute without a recorded fix shows a warning', async () => {
  const f = setup(); f.enable();
  assert.equal(f.elements['gps-awake-note'].hidden, false);
  f.time(59999); await f.tick(); assert.equal(f.elements['gps-stale'].hidden, true);
  f.time(1); await f.tick(); assert.equal(f.elements['gps-stale'].hidden, false);
  f.fresh(); await flush(); assert.equal(f.elements['gps-stale'].hidden, true);
  f.time(60000); await f.tick(); assert.equal(f.elements['gps-stale'].hidden, false);
  f.stop(); f.fresh(); await flush(); assert.equal(f.calls, 1);
  assert.equal(f.elements['gps-stale'].hidden, true); assert.equal(f.elements['gps-awake-note'].hidden, true);
});

test('a network failure or sign-in redirect stops sharing', async () => {
  for (const response of [{ error: new Error('Offline') }, { redirected: true }]) {
    const f = setup(response); f.enable(); f.position(); await f.tick();
    assert.equal(f.timer, null); assert.equal(f.elements['gps-auto'].checked, false);
  }
});
