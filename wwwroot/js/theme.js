(() => {
    const html = document.documentElement;

    function updateLabel() {
        const toggle = document.getElementById('theme-toggle');
        if (toggle) toggle.textContent = html.dataset.theme === 'dark' ? '☀ Light mode' : '☾ Dark mode';
    }

    try {
        const saved = localStorage.getItem('hopon-theme');
        const cookie = document.cookie.split('; ').find(value => value.startsWith('hopon-theme='))?.split('=')[1];
        const preferred = cookie === 'light' || cookie === 'dark' ? cookie : saved;
        if (preferred === 'light' || preferred === 'dark') html.dataset.theme = preferred;
    } catch { /* The server-rendered cookie preference still applies. */ }
    updateLabel();
    window.addEventListener('hopon:page-ready', updateLabel);
    document.addEventListener('click', event => {
        if (!event.target.closest('#theme-toggle')) return;
        const next = html.dataset.theme === 'dark' ? 'light' : 'dark';
        html.dataset.theme = next;
        document.cookie = `hopon-theme=${next};path=/;max-age=31536000;SameSite=Lax`;
        try { localStorage.setItem('hopon-theme', next); } catch { /* The cookie still applies. */ }
        updateLabel();
    });
})();
