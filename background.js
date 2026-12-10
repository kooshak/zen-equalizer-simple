/* Preferences seed, badge, keyboard command. No network, no analytics, no install/uninstall URLs. */
(() => {
    'use strict';
    const api = globalThis.browser ?? globalThis.chrome;
    const BANDS = globalThis.AEQ_BANDS || [30, 60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000];
    const status = new Map();

    const DEFAULTS = {
        enabled: false,
        persistent: false,
        preamp: 0,
        levels: BANDS.map(() => 0),
        pan: 0,
        mono: false,
        profile: 'Default',
        profiles: { Default: { preamp: 0, levels: BANDS.map(() => 0), pan: 0, mono: false } }
    };

    api.runtime.onInstalled.addListener(async () => {
        const stored = await api.storage.local.get(Object.keys(DEFAULTS));
        const patch = {};
        for (const key of Object.keys(DEFAULTS)) {
            if (stored[key] === undefined) patch[key] = DEFAULTS[key];
        }
        if (Object.keys(patch).length) await api.storage.local.set(patch);
    });

    /* "Persistent" off means the equalizer never survives a browser restart. */
    api.runtime.onStartup.addListener(async () => {
        const { persistent } = await api.storage.local.get({ persistent: false });
        if (!persistent) await api.storage.local.set({ enabled: false });
    });

    function badge(tabId, text, color) {
        try {
            api.action.setBadgeText({ tabId, text });
            api.action.setBadgeBackgroundColor({ tabId, color });
            if (api.action.setBadgeTextColor) api.action.setBadgeTextColor({ tabId, color: '#111' });
        } catch (e) {}
    }

    api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (msg && msg.method === 'status') {
            sendResponse({ status: status.get(msg.tabId) || 'idle' });
            return;
        }
        const tabId = sender.tab && sender.tab.id;
        if (tabId == null || !msg) return;
        if (msg.method === 'connected') { status.set(tabId, 'ok'); badge(tabId, '', '#4ade80'); }
        if (msg.method === 'blocked') { status.set(tabId, 'blocked'); badge(tabId, '!', '#f59e0b'); }
    });

    api.commands.onCommand.addListener(async (name) => {
        if (name !== 'toggle') return;
        const { enabled } = await api.storage.local.get({ enabled: false });
        await api.storage.local.set({ enabled: !enabled });
    });
})();