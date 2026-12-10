/* MAIN world: builds the audio graph and hooks the Web Audio / media element entry points.
   Chain: source -> preamp gain -> stereo panner -> 11 biquads -> destination.
   Nothing else sits in the signal path. */
(() => {
    'use strict';
    const BANDS = globalThis.AEQ_BANDS;
    const LAST = BANDS.length - 1;
    const nativeConnect = AudioNode.prototype.connect;

    const chains = new Map();   // source node -> graph
    const contexts = new Set();
    const seen = new WeakSet();
    const deferred = new Set();
    let port = null;

    const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
    const gainFromDb = (db) => Math.pow(10, num(db, 0) / 20);
    const enabled = () => port.dataset.enabled === 'true';
    const emit = (name) => port.dispatchEvent(new Event(name));

    function applyMono(ctx) {
        try {
            ctx.destination.channelCount = port.dataset.mono === 'true' ? 1 : ctx.destination.maxChannelCount;
        } catch (e) { /* destination may refuse the change */ }
    }

    function resumeAll() {
        contexts.forEach((c) => { if (c.state === 'suspended') c.resume().catch(() => {}); });
    }

    function build(source) {
        const ctx = source.context;
        contexts.add(ctx);

        const preamp = ctx.createGain();
        const pan = ctx.createStereoPanner();
        preamp.gain.value = gainFromDb(port.dataset.preamp);
        pan.pan.value = num(port.dataset.pan, 0);

        source.connect(preamp);
        preamp.connect(pan);

        const filters = BANDS.map((freq, i) => {
            const f = ctx.createBiquadFilter();
            f.type = i === 0 ? 'lowshelf' : (i === LAST ? 'highshelf' : 'peaking');
            f.frequency.value = freq;
            f.gain.value = num(port.dataset['b' + freq], 0);
            return f;
        });

        let node = pan;
        for (const f of filters) { node.connect(f); node = f; }

        chains.set(source, { ctx, preamp, pan, filters });
        applyMono(ctx);

        if (enabled()) {
            emit('aeq:connected');
            return nativeConnect.call(filters[LAST], ctx.destination);
        }
        return nativeConnect.call(source, ctx.destination);
    }

    function reconnect(source, graph) {
        source.disconnect();
        if (enabled()) {
            source.connect(graph.preamp);
            nativeConnect.call(graph.filters[LAST], graph.ctx.destination);
        } else {
            nativeConnect.call(source, graph.ctx.destination);
        }
    }

    function isLocal(url) {
        if (!url || url.startsWith('blob:') || url.startsWith('data:') || url.startsWith('mediasource:')) return true;
        try { return new URL(url, location.href).origin === location.origin; } catch (e) { return true; }
    }

    function capture(el) {
        if (!(el instanceof HTMLMediaElement) || seen.has(el)) return;
        if (!enabled()) { deferred.add(el); return; }
        seen.add(el);

        if (!el.hasAttribute('crossorigin') && el.readyState === 0) {
            el.setAttribute('crossorigin', 'anonymous');
        }
        if (!isLocal(el.currentSrc || el.src) && el.crossOrigin !== 'anonymous') {
            emit('aeq:blocked');
            return;
        }

        setTimeout(() => {
            try {
                const ctx = new AudioContext();
                build(ctx.createMediaElementSource(el));
                resumeAll();
            } catch (e) {
                emit('aeq:blocked');
            }
        }, 0);
    }

    function install() {
        AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
            apply(target, self, args) {
                const [dest] = args;
                if (dest instanceof AudioDestinationNode && dest.context === self.context) {
                    const existing = chains.get(self);
                    if (existing) return nativeConnect.call(enabled() ? existing.filters[LAST] : self, dest);
                    try { return build(self); } catch (e) { emit('aeq:blocked'); }
                }
                return Reflect.apply(target, self, args);
            }
        });

        HTMLMediaElement.prototype.play = new Proxy(HTMLMediaElement.prototype.play, {
            apply(target, self, args) {
                try { capture(self); } catch (e) {}
                resumeAll();
                return Reflect.apply(target, self, args);
            }
        });

        self.Audio = new Proxy(self.Audio, {
            construct(target, args, newTarget) {
                const el = Reflect.construct(target, args, newTarget);
                try { capture(el); } catch (e) {}
                return el;
            }
        });

        window.addEventListener('playing', (e) => capture(e.target), true);
        ['pointerdown', 'keydown'].forEach((ev) =>
            document.addEventListener(ev, resumeAll, { capture: true, passive: true }));

        port.addEventListener('aeq:levels', () => chains.forEach((g) =>
            g.filters.forEach((f, i) => { f.gain.value = num(port.dataset['b' + BANDS[i]], 0); })));
        port.addEventListener('aeq:preamp', () => chains.forEach((g) => { g.preamp.gain.value = gainFromDb(port.dataset.preamp); }));
        port.addEventListener('aeq:pan', () => chains.forEach((g) => { g.pan.pan.value = num(port.dataset.pan, 0); }));
        port.addEventListener('aeq:mono', () => chains.forEach((g) => applyMono(g.ctx)));
        port.addEventListener('aeq:enabled', () => {
            chains.forEach((g, source) => reconnect(source, g));
            if (enabled()) {
                deferred.forEach(capture);
                deferred.clear();
                if (chains.size) emit('aeq:connected');
            }
        });
    }

    function ready(cb) {
        const find = () => document.getElementById('aeq-port');
        const found = find();
        if (found) return cb(found);
        const mo = new MutationObserver(() => {
            const p = find();
            if (p) { mo.disconnect(); cb(p); }
        });
        mo.observe(document.documentElement || document, { childList: true, subtree: true });
    }

    ready((p) => { port = p; port.remove(); install(); });
})();