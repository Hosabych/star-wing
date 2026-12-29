// Lazy ZzFX arcade audio engine for Star Wing (loads zzfx only after first user gesture)

const SOUND_KEY = 'star_wing_sound_v1';

class SoundEngine {
  constructor() {
    this.enabled = true;
    try {
      this.enabled = localStorage.getItem(SOUND_KEY) !== '0';
    } catch { /* ignore */ }
    this.zzfx = null;
    this.loading = false;
    this.hidden = false;
    this.lastPlayed = {};

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this.hidden = Boolean(document.hidden);
      });
    }
  }

  unlock() {
    if (this.zzfx || this.loading) return;
    this.loading = true;
    import('zzfx')
      .then((m) => {
        if (m && typeof m.zzfx === 'function') {
          this.zzfx = m.zzfx;
          try { if (m.ZZFX) m.ZZFX.volume = 0.26; } catch { /* ignore */ }
        }
      })
      .catch(() => {})
      .finally(() => { this.loading = false; });
  }

  setEnabled(v) {
    this.enabled = Boolean(v);
    try { localStorage.setItem(SOUND_KEY, this.enabled ? '1' : '0'); } catch { /* ignore */ }
  }

  gate(id, ms) {
    const now = performance.now();
    if (this.lastPlayed[id] && now - this.lastPlayed[id] < ms) return false;
    this.lastPlayed[id] = now;
    return true;
  }

  play(params) {
    if (!this.enabled || this.hidden || !this.zzfx) return;
    try { this.zzfx(...params); } catch { /* ignore */ }
  }

  shoot() {
    if (!this.gate('shoot', 75)) return;
    this.play([0.14, 0.04, 860, 0.005, 0.025, 0.04, 1, 1.4, -18, 0, 0, 0, 0, 0.05]);
  }

  hit() {
    if (!this.gate('hit', 45)) return;
    this.play([0.16, 0.06, 260, 0.004, 0.02, 0.04, 4, 1.2, -10]);
  }

  explode(big = false) {
    if (!this.gate(big ? 'bigExp' : 'exp', big ? 120 : 60)) return;
    if (big) {
      this.play([0.38, 0.04, 92, 0.02, 0.24, 0.36, 4, 2.2, -4, 0, 0, 0, 0.06, 0.8]);
    } else {
      this.play([0.24, 0.05, 160, 0.01, 0.09, 0.16, 4, 1.7, -8, 0, 0, 0, 0.02, 0.5]);
    }
  }

  pickup() {
    if (!this.gate('pickup', 60)) return;
    this.play([0.28, 0.02, 540, 0.01, 0.07, 0.14, 1, 1.4, 8, 0, 260, 0.04]);
  }

  coin() {
    if (!this.gate('coin', 50)) return;
    this.play([0.18, 0.02, 880, 0.006, 0.03, 0.07, 1, 1.2, 4, 0, 180, 0.02]);
  }

  emp() {
    this.play([0.42, 0.02, 220, 0.04, 0.28, 0.42, 2, 1.8, -10, 0, -140, 0.06, 0.05, 0.35]);
  }

  bossAlarm() {
    this.play([0.38, 0.02, 130, 0.06, 0.28, 0.42, 3, 2.0, 2, 0, 40, 0.12, 0.08]);
  }

  hurt() {
    this.play([0.34, 0.03, 190, 0.01, 0.14, 0.24, 3, 1.9, -12, 0, 0, 0, 0.03, 0.4]);
  }

  victory() {
    this.play([0.34, 0.02, 523, 0.02, 0.18, 0.32, 1, 1.4, 6, 0, 320, 0.07, 0.05]);
  }

  defeat() {
    this.play([0.34, 0.02, 260, 0.03, 0.22, 0.40, 3, 1.8, -6, 0, -90, 0.09, 0.06, 0.2]);
  }

  click() {
    if (!this.gate('click', 40)) return;
    this.play([0.14, 0.01, 640, 0.004, 0.02, 0.03, 1, 1.2, 6]);
  }

  graze() {
    if (!this.gate('graze', 55)) return;
    this.play([0.16, 0.01, 1320, 0.002, 0.015, 0.03, 0, 1.1, 12, 0, 220, 0.01]);
  }

  overdrive() {
    this.play([0.38, 0.02, 440, 0.03, 0.22, 0.34, 1, 1.6, 10, 0, 440, 0.07, 0.05]);
  }

  perfect() {
    this.play([0.36, 0.02, 659, 0.02, 0.16, 0.28, 1, 1.5, 8, 0, 380, 0.06, 0.04]);
  }

  perk() {
    this.play([0.28, 0.02, 587, 0.01, 0.09, 0.18, 1, 1.4, 8, 0, 290, 0.04]);
  }
}

export const sound = new SoundEngine();
