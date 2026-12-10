/* Single source of truth for the filter bank. Loaded in both content-script worlds and in the popup. */
globalThis.AEQ_BANDS = [30, 60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000];
globalThis.AEQ_LABELS = ['30', '60', '170', '310', '600', '1K', '3K', '6K', '12K', '14K', '16K'];
globalThis.AEQ_MIN = -20;
globalThis.AEQ_MAX = 20;