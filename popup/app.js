(() => {
    'use strict';
    const api = globalThis.browser ?? globalThis.chrome;
    const BANDS = globalThis.AEQ_BANDS;
    const LABELS = globalThis.AEQ_LABELS;
    const MIN = globalThis.AEQ_MIN, MAX = globalThis.AEQ_MAX;
    const $ = (id) => document.getElementById(id);
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const flat = () => BANDS.map(() => 0);

    const PRESETS = [
        ['Flat', 0, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
        ['Deep Bass', -4, [9, 5, 2, 0, -1, -1, 0, 0, 0, 0, 0]],
        ['Bass Boost', -3, [4, 6, 4, 1, 0, 0, 0, 0, 0, 0, 0]],
        ['Treble Boost', -3, [0, 0, 0, 0, 0, 0, 2, 4, 6, 7, 7]],
        ['Vocal', -2, [0, -3, -2, 0, 2, 4, 5, 3, 1, 0, -1]],
        ['Rock', -3, [3, 5, 4, 2, -1, -2, 1, 3, 4, 4, 3]],
        ['Pop', -2, [1, 2, 3, 4, 3, 1, 2, 3, 3, 2, 1]],
        ['Electronic', -4, [6, 6, 5, 1, -1, -2, 1, 3, 5, 5, 4]],
        ['Loudness', -4, [5, 6, 4, 0, -1, -2, 0, 2, 4, 5, 5]],
        ['Late Night', -6, [1, 2, 1, 0, 1, 2, 2, 1, 0, -1, -2]],
        ['Small Speakers', -1, [-8, -6, -4, 1, 3, 4, 3, 2, 1, 0, -1]]
    ];

    const STATUS = {
        idle: ['no audio', 'Start playback on the page, then enable the equalizer.'],
        ok: ['active', 'The equalizer is processing audio on this page.'],
        blocked: ['cross-origin', 'This media is served cross-origin without CORS headers and cannot be equalized.']
    };

    let S = { enabled: false, persistent: false, preamp: 0, levels: flat(), pan: 0, mono: false, profile: 'Default' };
    let profiles = { Default: { preamp: 0, levels: flat(), pan: 0, mono: false } };
    const faders = [];

    const snapshot = () => ({ preamp: S.preamp, levels: S.levels.slice(), pan: S.pan, mono: S.mono });

    async function save(patch) {
        Object.assign(S, patch);
        paint();
        try { await api.storage.local.set(patch); } catch (e) {}
    }

    function matchPreset() {
        for (const [name, pre, levels] of PRESETS) {
            if (Math.abs(pre - S.preamp) < 0.05 && levels.every((v, i) => Math.abs(v - S.levels[i]) < 0.05)) return name;
        }
        return 'Custom';
    }

    /* ---------- vertical faders ---------- */

    function makeFader(kind, index, label) {
        const el = document.createElement('div');
        el.className = 'fader';

        const val = document.createElement('span');
        val.className = 'val';
        val.textContent = '0.0';

        const track = document.createElement('div');
        track.className = 'track';
        track.tabIndex = 0;
        track.setAttribute('role', 'slider');
        track.setAttribute('aria-orientation', 'vertical');
        track.setAttribute('aria-valuemin', String(MIN));
        track.setAttribute('aria-valuemax', String(MAX));
        track.setAttribute('aria-valuenow', '0');
        track.setAttribute('aria-label', kind === 'preamp' ? 'Preamp' : label + ' Hz');

        const fill = document.createElement('div');
        fill.className = 'fill';
        const cap = document.createElement('div');
        cap.className = 'cap';
        track.append(fill, cap);

        const labelEl = document.createElement('span');
        labelEl.className = 'label';
        labelEl.textContent = label;

        el.append(val, track, labelEl);

        const CAP = 12;

        const read = () => (kind === 'preamp' ? S.preamp : S.levels[index]);
        const write = (v) => {
            v = clamp(Math.round(v * 10) / 10, MIN, MAX);
            if (Math.abs(v) < 0.35) v = 0;
            if (kind === 'preamp') save({ preamp: v });
            else { const l = S.levels.slice(); l[index] = v; save({ levels: l }); }
        };

        const paintOne = () => {
            const v = read();
            const usable = Math.max(10, track.clientHeight - CAP);
            const y = ((MAX - v) / (MAX - MIN)) * usable;
            cap.style.top = y + 'px';
            const mid = usable / 2 + CAP / 2, cur = y + CAP / 2;
            fill.style.top = Math.min(mid, cur) + 'px';
            fill.style.height = Math.abs(cur - mid) + 'px';
            val.textContent = (v > 0 ? '+' : '') + v.toFixed(1);
            val.className = 'val' + (v > 0 ? ' up' : v < 0 ? ' down' : '');
            track.setAttribute('aria-valuenow', String(v));
            track.setAttribute('aria-valuetext', v.toFixed(1) + ' dB');
        };

        const fromY = (clientY, fine) => {
            const r = track.getBoundingClientRect();
            const usable = Math.max(10, r.height - CAP);
            const y = clamp(clientY - r.top - CAP / 2, 0, usable);
            const step = fine ? 0.1 : 0.5;
            write(Math.round((MAX - (y / usable) * (MAX - MIN)) / step) * step);
        };

        track.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            track.setPointerCapture(e.pointerId);
            track.dataset.drag = '1';
            track.focus({ preventScroll: true });
            fromY(e.clientY, e.shiftKey);
        });
        track.addEventListener('pointermove', (e) => { if (track.dataset.drag) fromY(e.clientY, e.shiftKey); });
        const stop = (e) => { delete track.dataset.drag; try { track.releasePointerCapture(e.pointerId); } catch (err) {} };
        track.addEventListener('pointerup', stop);
        track.addEventListener('pointercancel', stop);
        track.addEventListener('lostpointercapture', () => { delete track.dataset.drag; });
        track.addEventListener('dblclick', () => write(0));
        track.addEventListener('wheel', (e) => {
            e.preventDefault();
            write(read() + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.1 : 0.5));
        }, { passive: false });
        track.addEventListener('keydown', (e) => {
            const step = e.shiftKey ? 0.1 : 0.5;
            const map = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: 5, PageDown: -5 };
            if (e.key in map) { e.preventDefault(); write(read() + map[e.key]); }
            else if (e.key === 'Home') { e.preventDefault(); write(MIN); }
            else if (e.key === 'End') { e.preventDefault(); write(MAX); }
            else if (e.key === '0' || e.key === 'Backspace') { e.preventDefault(); write(0); }
        });

        faders.push(paintOne);
        return el;
    }

    $('preamp').appendChild(makeFader('preamp', -1, 'Preamp'));
    LABELS.forEach((l, i) => $('bands').appendChild(makeFader('band', i, l)));

    /* ---------- balance ---------- */

    const pan = $('pan'), panFill = pan.querySelector('.hfill'), panCap = pan.querySelector('.hcap');
    const CAPW = 11;

    function paintPan() {
        const usable = Math.max(10, pan.clientWidth - CAPW);
        const x = ((S.pan + 1) / 2) * usable + CAPW / 2;
        const mid = usable / 2 + CAPW / 2;
        panCap.style.left = x + 'px';
        panFill.style.left = Math.min(mid, x) + 'px';
        panFill.style.width = Math.abs(x - mid) + 'px';
        const n = Math.round(Math.abs(S.pan) * 100);
        pan.setAttribute('aria-valuenow', String(Math.round(S.pan * 100)));
        pan.setAttribute('aria-valuetext', n === 0 ? 'center' : (S.pan < 0 ? 'left ' : 'right ') + n);
    }
    function setPan(v) {
        v = clamp(Math.round(v * 100) / 100, -1, 1);
        if (Math.abs(v) < 0.035) v = 0;
        save({ pan: v });
    }
    function panFromX(clientX, fine) {
        const r = pan.getBoundingClientRect();
        const usable = Math.max(10, r.width - CAPW);
        const x = clamp(clientX - r.left - CAPW / 2, 0, usable);
        const step = fine ? 0.01 : 0.05;
        setPan(Math.round(((x / usable) * 2 - 1) / step) * step);
    }
    pan.addEventListener('pointerdown', (e) => {
        e.preventDefault(); pan.setPointerCapture(e.pointerId); pan.dataset.drag = '1';
        pan.focus({ preventScroll: true }); panFromX(e.clientX, e.shiftKey);
    });
    pan.addEventListener('pointermove', (e) => { if (pan.dataset.drag) panFromX(e.clientX, e.shiftKey); });
    const panStop = (e) => { delete pan.dataset.drag; try { pan.releasePointerCapture(e.pointerId); } catch (err) {} };
    pan.addEventListener('pointerup', panStop);
    pan.addEventListener('pointercancel', panStop);
    pan.addEventListener('lostpointercapture', () => { delete pan.dataset.drag; });
    pan.addEventListener('dblclick', () => setPan(0));
    pan.addEventListener('wheel', (e) => { e.preventDefault(); setPan(S.pan + (e.deltaY < 0 ? 0.05 : -0.05)); }, { passive: false });
    pan.addEventListener('keydown', (e) => {
        const s = e.shiftKey ? 0.01 : 0.05;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setPan(S.pan + s); }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setPan(S.pan - s); }
        else if (e.key === 'Home') { e.preventDefault(); setPan(-1); }
        else if (e.key === 'End') { e.preventDefault(); setPan(1); }
        else if (e.key === '0' || e.key === 'Backspace') { e.preventDefault(); setPan(0); }
    });

    /* ---------- presets ---------- */

    const presetSel = $('presets');
    PRESETS.forEach(([name]) => presetSel.add(new Option(name, name)));
    presetSel.add(new Option('Custom', 'Custom'));
    presetSel.addEventListener('change', () => {
        const p = PRESETS.find((x) => x[0] === presetSel.value);
        if (p) save({ preamp: p[1], levels: p[2].slice() });
    });

    /* ---------- profiles ---------- */

    const profileSel = $('profile');
    function paintProfiles() {
        profileSel.replaceChildren();
        Object.keys(profiles)
            .sort((a, b) => (a === 'Default' ? -1 : b === 'Default' ? 1 : a.localeCompare(b)))
            .forEach((n) => profileSel.add(new Option(n, n)));
        if (!profiles[S.profile]) S.profile = 'Default';
        profileSel.value = S.profile;
        $('remove').disabled = S.profile === 'Default';
    }
    profileSel.addEventListener('change', () => {
        const p = profiles[profileSel.value];
        if (!p) return;
        save({ profile: profileSel.value, preamp: p.preamp, levels: p.levels.slice(), pan: p.pan, mono: p.mono });
    });

    const namebox = $('namebox'), pname = $('pname');
    function openNamebox() {
        namebox.hidden = false;
        $('store').hidden = true;
        $('remove').hidden = true;
        $('status').hidden = true;
        pname.value = S.profile === 'Default' ? '' : S.profile;
        pname.focus();
        pname.select();
    }
    function closeNamebox() {
        namebox.hidden = true;
        $('store').hidden = false;
        $('remove').hidden = false;
        $('status').hidden = false;
        $('store').focus({ preventScroll: true });
    }
    $('store').addEventListener('click', openNamebox);
    $('cancel').addEventListener('click', closeNamebox);
    pname.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); $('save').click(); }
        if (e.key === 'Escape') { e.preventDefault(); closeNamebox(); }
    });
    $('save').addEventListener('click', async () => {
        const name = pname.value.trim().slice(0, 32);
        if (!name || name === 'Default') { pname.focus(); return; }
        profiles[name] = snapshot();
        S.profile = name;
        paintProfiles();
        closeNamebox();
        try { await api.storage.local.set({ profiles, profile: name }); } catch (e) {}
    });
    $('remove').addEventListener('click', async () => {
        if (S.profile === 'Default') return;
        delete profiles[S.profile];
        const d = profiles.Default;
        paintProfiles();
        await save({ profile: 'Default', preamp: d.preamp, levels: d.levels.slice(), pan: d.pan, mono: d.mono });
        try { await api.storage.local.set({ profiles }); } catch (e) {}
    });

    /* ---------- switches ---------- */

    $('enabled').addEventListener('change', (e) => save({ enabled: e.target.checked }));
    $('persistent').addEventListener('change', (e) => save({ persistent: e.target.checked }));
    $('mono').addEventListener('change', (e) => save({ mono: e.target.checked }));
    $('reset').addEventListener('click', () => save({ preamp: 0 }));

    document.addEventListener('keydown', (e) => {
        if (/^(INPUT|SELECT)$/.test(e.target.tagName)) return;
        if (e.key.toLowerCase() === 'e') save({ enabled: !S.enabled });
        if (e.key === '0') save({ preamp: 0, levels: flat() });
    });

    /* ---------- paint & boot ---------- */

    function setStatus(key) {
        const [text, title] = STATUS[key] || STATUS.idle;
        const el = $('status');
        el.textContent = text;
        el.title = title;
        el.className = 'status' + (key === 'blocked' ? ' warn' : '');
    }

    function paint() {
        $('enabled').checked = S.enabled;
        $('persistent').checked = S.persistent;
        $('mono').checked = S.mono;
        presetSel.value = matchPreset();
        faders.forEach((f) => f());
        paintPan();
        $('remove').disabled = S.profile === 'Default';
    }

    async function boot() {
        setStatus('idle');
        let stored = {};
        try {
            stored = await api.storage.local.get(['enabled', 'persistent', 'preamp', 'levels', 'pan', 'mono', 'profile', 'profiles']);
        } catch (e) {}
        if (stored.profiles && typeof stored.profiles === 'object') profiles = stored.profiles;
        if (!profiles.Default) profiles.Default = { preamp: 0, levels: flat(), pan: 0, mono: false };
        S = Object.assign(S, {
            enabled: stored.enabled === true,
            persistent: stored.persistent === true,
            preamp: Number(stored.preamp) || 0,
            levels: Array.isArray(stored.levels) && stored.levels.length === BANDS.length ? stored.levels : flat(),
            pan: Number(stored.pan) || 0,
            mono: stored.mono === true,
            profile: stored.profile || 'Default'
        });
        paintProfiles();
        paint();
        requestAnimationFrame(paint);

        try {
            const [tab] = await api.tabs.query({ active: true, currentWindow: true });
            if (tab) {
                const res = await api.runtime.sendMessage({ method: 'status', tabId: tab.id });
                setStatus(res && res.status ? res.status : 'idle');
            }
        } catch (e) {}
    }

    window.addEventListener('resize', paint);
    boot();
})();