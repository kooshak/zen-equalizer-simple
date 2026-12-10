/* Isolated world: owns preferences, mirrors them onto a detached DOM node the page cannot see. */
(() => {
    'use strict';
    const api = globalThis.browser ?? globalThis.chrome;
    const BANDS = globalThis.AEQ_BANDS;

    const port = document.createElement('span');
    port.id = 'aeq-port';
    (document.documentElement || document).appendChild(port);

    const emit = (name) => port.dispatchEvent(new Event(name));
    const flat = () => BANDS.map(() => 0);

    api.storage.local.get(['enabled', 'preamp', 'levels', 'pan', 'mono']).then((s) => {
        const levels = Array.isArray(s.levels) ? s.levels : flat();
        port.dataset.enabled = String(s.enabled === true);
        port.dataset.preamp = String(Number(s.preamp) || 0);
        port.dataset.pan = String(Number(s.pan) || 0);
        port.dataset.mono = String(s.mono === true);
        BANDS.forEach((b, i) => { port.dataset['b' + b] = String(Number(levels[i]) || 0); });
    }).catch(() => {});

    api.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        if (changes.levels) {
            const v = changes.levels.newValue || flat();
            BANDS.forEach((b, i) => { port.dataset['b' + b] = String(Number(v[i]) || 0); });
            emit('aeq:levels');
        }
        if (changes.preamp) { port.dataset.preamp = String(Number(changes.preamp.newValue) || 0); emit('aeq:preamp'); }
        if (changes.pan) { port.dataset.pan = String(Number(changes.pan.newValue) || 0); emit('aeq:pan'); }
        if (changes.mono) { port.dataset.mono = String(changes.mono.newValue === true); emit('aeq:mono'); }
        if (changes.enabled) { port.dataset.enabled = String(changes.enabled.newValue === true); emit('aeq:enabled'); }
    });

    const report = (method) => () => { try { api.runtime.sendMessage({ method }).catch(() => {}); } catch (e) {} };
    port.addEventListener('aeq:connected', report('connected'));
    port.addEventListener('aeq:blocked', report('blocked'));
})();