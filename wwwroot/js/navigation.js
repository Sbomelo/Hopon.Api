(() => {
    const pageSelector = '[data-hopon-page]';
    let currentPage = document.querySelector(pageSelector);
    if (!currentPage) return;

    const pageStyles = new Set(styles(document, location.href));
    history.scrollRestoration = 'manual';
    let displayedUrl = location.href;
    let pending;
    let backAfterPost;
    const status = document.createElement('div');
    status.className = 'hopon-navigation-status';
    status.setAttribute('role', 'status');
    status.hidden = true;
    document.body.append(status);

    function isHoponPage(url) {
        return url.origin === location.origin &&
            (url.pathname === '/' || /^\/(Admin|Driver|Staff)(\/|$)/i.test(url.pathname));
    }

    function styles(page, baseUrl) {
        return [...page.querySelectorAll('link[rel="stylesheet"]')]
            .map(link => new URL(link.getAttribute('href'), baseUrl))
            .filter(url => url.origin === location.origin)
            .map(url => url.href);
    }

    async function prepareStyles(urls) {
        await Promise.all(urls.map(url => {
            const existing = [...document.querySelectorAll('link[rel="stylesheet"]')].find(link => link.href === url);
            if (existing) return existing.hoponLoaded;
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = url;
            link.media = 'not all';
            link.hoponLoaded = new Promise((resolve, reject) => {
                link.onload = resolve;
                link.onerror = () => { link.remove(); reject(new Error('Styles failed to load.')); };
            });
            document.head.append(link);
            return link.hoponLoaded;
        }));
    }

    async function startPageScripts(page, baseUrl) {
        // Vite rewrites the passenger entry script when it builds index.html.
        const selector = currentPage.dataset.hoponPage === 'passenger'
            ? 'script[type="module"][src]:not([src="/@vite/client"])'
            : 'script[data-hopon-theme][src], script[data-hopon-script][src]';
        for (const source of page.querySelectorAll(selector)) {
            const isTheme = source.hasAttribute('data-hopon-theme');
            if (isTheme && document.querySelector('script[data-hopon-theme]')) continue;
            const url = new URL(source.getAttribute('src'), baseUrl);
            if (url.origin !== location.origin) continue;
            const script = document.createElement('script');
            script.src = url.href;
            script.type = source.type;
            if (isTheme) script.dataset.hoponTheme = '';
            await new Promise((resolve, reject) => {
                script.onload = resolve;
                script.onerror = () => { script.remove(); reject(new Error('Scripts failed to load.')); };
                document.body.append(script);
            }).finally(() => { if (!isTheme) script.remove(); });
        }
    }

    async function swapPage(updatePage) {
        if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            await document.startViewTransition(updatePage).updateCallbackDone;
        } else {
            updatePage();
        }
    }

    async function navigate(url, { method = 'GET', body, fromHistory = false } = {}) {
        if (pending?.method === 'POST') {
            if (fromHistory) backAfterPost = url;
            return;
        }
        pending?.controller.abort();
        const scrollY = fromHistory ? history.state?.scrollY ?? 0 : window.scrollY;
        const request = { method, controller: new AbortController() };
        pending = request;
        status.hidden = true;
        status.removeAttribute('data-error');
        currentPage.setAttribute('aria-busy', 'true');
        const showLoading = setTimeout(() => {
            if (pending !== request) return;
            status.innerHTML = '<span class="hopon-loading"><span class="hopon-spinner" aria-hidden="true"></span> Loading…</span>';
            status.hidden = false;
        }, 120);

        try {
            const response = await fetch(url, {
                method, body, signal: request.controller.signal, cache: 'no-store', headers: { Accept: 'text/html' }
            });
            const finalUrl = new URL(response.url);
            if (response.status >= 500 || !isHoponPage(finalUrl) || !response.headers.get('content-type')?.includes('text/html')) {
                throw new Error('Page unavailable.');
            }
            const page = new DOMParser().parseFromString(await response.text(), 'text/html');
            const nextPage = page.querySelector(pageSelector);
            if (!nextPage && response.ok && method === 'GET' && finalUrl.pathname.toLowerCase() === '/staff/login') {
                location.assign(finalUrl.href);
                return;
            }
            if (!nextPage) throw new Error('Page unavailable.');
            const newStyles = styles(page, finalUrl);
            await prepareStyles(newStyles);
            if (pending !== request || backAfterPost) return;

            const nextUrl = method === 'POST' && !response.redirected ? displayedUrl : finalUrl.href;
            const samePage = nextUrl === displayedUrl;
            await swapPage(() => {
                if (pending !== request || backAfterPost) return;

                if (fromHistory) history.replaceState({ scrollY }, '', nextUrl);
                else if (!samePage) {
                    history.replaceState({ scrollY }, '', displayedUrl);
                    history.pushState(null, '', nextUrl);
                }
                displayedUrl = nextUrl;

                window.dispatchEvent(new CustomEvent('hopon:page-leave', { detail: { method, nextPage } }));
                for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
                    if (pageStyles.has(link.href) || newStyles.includes(link.href)) {
                        link.media = newStyles.includes(link.href) ? 'all' : 'not all';
                    }
                }
                for (const href of newStyles) pageStyles.add(href);
                document.title = page.title;
                nextPage.classList.add('hopon-page-enter');
                nextPage.setAttribute('aria-busy', 'true');
                nextPage.inert = true;
                currentPage.replaceWith(nextPage);
                currentPage = nextPage;
                window.scrollTo(0, fromHistory || samePage ? scrollY : 0);
            });
            if (pending !== request || currentPage !== nextPage) return;
            await startPageScripts(page, finalUrl);
            if (pending !== request) return;
            currentPage.inert = false;
            window.dispatchEvent(new Event('hopon:page-ready'));
            const heading = currentPage.querySelector('h1, main');
            if (heading && !currentPage.contains(document.activeElement)) {
                heading.tabIndex = -1;
                heading.focus({ preventScroll: true });
            }
            status.hidden = true;
        } catch {
            if (pending !== request || backAfterPost) return;
            if (fromHistory) history.replaceState(null, '', displayedUrl);
            status.setAttribute('data-error', '');
            status.textContent = method === 'POST'
                ? 'Hopon could not confirm the result. Check before submitting again.'
                : 'Could not open this page. Try again.';
            status.hidden = false;
        } finally {
            clearTimeout(showLoading);
            if (pending === request) {
                pending = null;
                currentPage.inert = false;
                currentPage.removeAttribute('aria-busy');
                if (backAfterPost) {
                    const backUrl = backAfterPost;
                    backAfterPost = null;
                    void navigate(backUrl, { fromHistory: true });
                }
            }
        }
    }

    document.addEventListener('click', event => {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest('a[href]');
        if (!link || link.target || link.hasAttribute('download')) return;
        const url = new URL(link.href);
        if (!isHoponPage(url) || url.hash) return;
        event.preventDefault();
        void navigate(url);
    });

    document.addEventListener('submit', event => {
        const form = event.target;
        if (event.defaultPrevented || !form.closest('[data-hopon-page="staff"]') || form.target) return;
        const submitter = event.submitter;
        if (submitter?.formTarget) return;
        const url = new URL(submitter?.hasAttribute('formaction') ? submitter.formAction : form.action);
        const method = (submitter?.hasAttribute('formmethod') ? submitter.formMethod : form.method).toUpperCase();
        if (!isHoponPage(url) || (method !== 'GET' && method !== 'POST')) return;

        event.preventDefault();
        if (pending?.method === 'POST') return;
        const data = new FormData(form, submitter);
        if (method === 'GET') {
            url.search = new URLSearchParams(data);
            void navigate(url);
        } else {
            const body = form.enctype === 'multipart/form-data' ? data : new URLSearchParams(data);
            void navigate(url, { method, body });
        }
    });

    window.addEventListener('popstate', () => {
        const url = new URL(location.href);
        if (isHoponPage(url) && (url.href !== displayedUrl || pending)) void navigate(url, { fromHistory: true });
    });
})();
