(() => {
    const form = document.getElementById('gps-form');
    if (!form) return;
    const toggle = document.getElementById('gps-auto');
    const stopButton = document.getElementById('gps-stop');
    const indicator = document.getElementById('gps-indicator');
    const status = document.getElementById('gps-status');
    const button = document.getElementById('gps-btn');
    let watch = null, timer = null, latest = null, controller = null;
    // Devices share every 5–10 seconds; Hopon uses 10 seconds and starts off.
    function stop() {
        if (watch !== null) navigator.geolocation.clearWatch(watch);
        clearInterval(timer);
        controller?.abort();
        controller = null;
        watch = timer = latest = null;
        toggle.checked = false;
        indicator.hidden = stopButton.hidden = true;
    }
    async function send(position) {
        if (controller || Date.now() - position.timestamp > 30000) return;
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
            if (result.outcome === 'rejected' ||
                (!response.ok && response.status !== 429 && result.outcome !== 'implausible')) stop();
        } catch {
            if (controller === request) {
                stop();
                status.textContent = 'Could not share location. Check your data connection.';
            }
        } finally {
            clearTimeout(timeout);
            if (controller === request) controller = null;
        }
    }
    function failure(error) { stop(); status.textContent = 'Could not get location: ' + error.message; }
    toggle.addEventListener('change', () => {
        if (!toggle.checked) { stop(); return; }
        if (!navigator.geolocation) { failure({ message: 'Geolocation is unavailable.' }); return; }
        indicator.hidden = stopButton.hidden = false;
        status.textContent = 'Waiting for GPS…';
        watch = navigator.geolocation.watchPosition(p => { latest = p; }, failure,
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
        timer = setInterval(() => { if (latest) send(latest); }, 10000);
    });
    stopButton.addEventListener('click', () => { stop(); status.textContent = 'Location sharing stopped.'; });
    button.addEventListener('click', () => {
        if (!navigator.geolocation) { failure({ message: 'Geolocation is unavailable.' }); return; }
        navigator.geolocation.getCurrentPosition(send, failure, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
    });
    window.addEventListener('pagehide', stop);
})();
