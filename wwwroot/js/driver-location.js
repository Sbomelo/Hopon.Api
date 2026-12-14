(() => {
    const form = document.getElementById('gps-form');
    if (!form) return;
    const toggle = document.getElementById('gps-auto');
    const stopButton = document.getElementById('gps-stop');
    const indicator = document.getElementById('gps-indicator');
    const status = document.getElementById('gps-status');
    const button = document.getElementById('gps-btn');
    const awakeNote = document.getElementById('gps-awake-note');
    const staleWarning = document.getElementById('gps-stale');
    const options = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 };
    const page = new AbortController();
    let watch = null, timer = null, controller = null, session = null;
    let wakeLock = null, wakeRequest = 0;

    function releaseWakeLock() {
        wakeRequest++;
        if (wakeLock && !wakeLock.released) wakeLock.release().catch(() => {});
        wakeLock = null;
    }

    async function keepScreenAwake() {
        if (document.visibilityState !== 'visible' || (wakeLock && !wakeLock.released)) return;
        awakeNote.hidden = false;
        if (!navigator.wakeLock) return;
        const id = ++wakeRequest;
        try {
            const lock = await navigator.wakeLock.request('screen');
            if (id !== wakeRequest) { await lock.release(); return; }
            wakeLock = lock;
            awakeNote.hidden = !lock.released;
            lock.addEventListener('release', () => {
                if (wakeLock === lock) {
                    wakeLock = null;
                    awakeNote.hidden = false;
                }
            });
        } catch { /* The browser can refuse a lock. Leave the screen-on note visible. */ }
    }

    function stop() {
        session = null;
        releaseWakeLock();
        if (watch !== null) navigator.geolocation.clearWatch(watch);
        clearInterval(timer);
        controller?.abort();
        controller = watch = timer = null;
        toggle.checked = false;
        indicator.hidden = stopButton.hidden = awakeNote.hidden = staleWarning.hidden = true;
    }
    async function send(position) {
        if (page.signal.aborted || controller || Date.now() - position.timestamp > 30000) return;
        const request = new AbortController();
        controller = request;
        const timeout = setTimeout(() => request.abort(), 15000);
        try {
            const data = new FormData(form);
            data.set('Latitude', position.coords.latitude);
            data.set('Longitude', position.coords.longitude);
            const response = await fetch(form.action, { method: 'POST', body: data,
                headers: { 'X-Requested-With': 'fetch' }, signal: request.signal });
            if (controller !== request) return;
            if (response.redirected) { stop(); status.textContent = 'Please sign in again.'; return; }
            if (response.status >= 500) {
                status.textContent = 'Hopon could not record this fix. Try again shortly.';
                return;
            }
            const result = await response.json();
            if (controller !== request) return;
            status.textContent = result.message;
            if (session && result.outcome === 'recorded') {
                session.lastRecordedAt = Date.now();
                staleWarning.hidden = true;
            }
            if (result.outcome === 'rejected' ||
                (!response.ok && response.status !== 429 && result.outcome !== 'implausible')) stop();
        } catch {
            if (controller === request) {
                stop();
                status.textContent = 'Could not share location. Check your data connection.';
            }
        } finally {
            clearTimeout(timeout);
            if (controller === request) {
                controller = null;
                sendFreshFix();
            }
        }
    }
    function failure(error) { stop(); status.textContent = 'Could not get location: ' + error.message; }
    function sendFreshFix() {
        if (!session?.waiting || controller || !session.latest) return;
        if (Date.now() - session.latest.timestamp > 30000) return;
        session.waiting = false;
        send(session.latest);
    }

    function updateWarning() {
        staleWarning.hidden = Date.now() - session.lastRecordedAt < 60000;
    }

    function startSharing() {
        if (!toggle.checked) { stop(); return; }
        if (!navigator.geolocation) { failure({ message: 'Geolocation is unavailable.' }); return; }
        const current = { latest: null, lastRecordedAt: Date.now(), waiting: false, freshFrom: 0 };
        session = current;
        function onPosition(position) {
            if (session !== current || position.timestamp < current.freshFrom) return;
            if (!current.latest || position.timestamp >= current.latest.timestamp) current.latest = position;
            sendFreshFix();
        }
        function onError(error) {
            if (session !== current) return;
            if (error.code === 2 || error.code === 3) status.textContent = 'Waiting for a fresh GPS fix…';
            else failure(error);
        }
        let pending = false;
        current.requestFix = () => {
            current.waiting = true;
            if (pending) return;
            pending = true;
            navigator.geolocation.getCurrentPosition(position => {
                pending = false;
                onPosition(position);
            }, error => {
                pending = false;
                onError(error);
            }, options);
        };
        indicator.hidden = stopButton.hidden = false;
        status.textContent = 'Waiting for GPS…';
        keepScreenAwake();
        watch = navigator.geolocation.watchPosition(onPosition, onError, options);
        timer = setInterval(() => {
            updateWarning();
            if (current.latest && Date.now() - current.latest.timestamp <= 30000) send(current.latest);
            else current.requestFix();
        }, 10000);
    }

    toggle.addEventListener('change', startSharing);
    document.addEventListener('visibilitychange', () => {
        if (!session) return;
        if (document.visibilityState !== 'visible') { releaseWakeLock(); return; }
        keepScreenAwake();
        updateWarning();
        session.freshFrom = Date.now();
        session.latest = null;
        session.requestFix();
    }, { signal: page.signal });
    // Carry explicit consent across a driver's delay/stop form POST for this trip only.
    const resumeKey = 'hopon-sharing-postback';
    function rememberSharing() {
        try { sessionStorage.setItem(resumeKey, form.dataset.trip); } catch { /* Sharing can be restarted manually. */ }
    }

    try {
        if (sessionStorage.getItem(resumeKey) === form.dataset.trip) {
            toggle.checked = true;
            startSharing();
        }
        sessionStorage.removeItem(resumeKey);
    } catch { /* Storage can be disabled on a phone. */ }
    stopButton.addEventListener('click', () => { stop(); status.textContent = 'Location sharing stopped.'; });
    button.addEventListener('click', () => {
        if (!navigator.geolocation) { failure({ message: 'Geolocation is unavailable.' }); return; }
        navigator.geolocation.getCurrentPosition(send, failure, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
    });
    window.addEventListener('hopon:page-leave', event => {
        const nextForm = event.detail.nextPage.querySelector('#gps-form');
        if (event.detail.method === 'POST' && toggle.checked && nextForm?.dataset.trip === form.dataset.trip) {
            rememberSharing();
        }
        stop();
        page.abort();
    }, { once: true });
    window.addEventListener('pagehide', stop, { signal: page.signal });
})();
