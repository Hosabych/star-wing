// 60 FPS Canvas 2D renderer for Star Wing:
// - Offscreen simplex-noise nebula cached ONCE per sector (never per frame)
// - 3-layer parallax starfield
// - Baked 2x procedural sprites for ships, enemies & bosses (zero ctx.shadowBlur in loops)
// - Crisp 60ms hit flash, boss telegraphs & canvas-only damped shake

import { createNoise2D } from 'simplex-noise';
import { WORLD_W, WORLD_H, SECTORS, getShipById, mulberry32 } from './data.js';

export class StarWingRenderer {
  constructor() {
    this.nebulaCache = new Map();
    this.spriteCache = new Map();
    this.stars = this.createParallaxStars();
  }

  createParallaxStars() {
    const rng = mulberry32(9901);
    const layers = [
      { count: 38, speed: 24, size: 1.1, alpha: 0.45 },
      { count: 28, speed: 52, size: 1.6, alpha: 0.7 },
      { count: 16, speed: 96, size: 2.2, alpha: 0.92 },
    ];
    const out = [];
    for (const l of layers) {
      for (let i = 0; i < l.count; i++) {
        out.push({
          x: rng() * WORLD_W,
          y: rng() * WORLD_H,
          speed: l.speed,
          size: l.size,
          alpha: l.alpha,
          twinkle: rng() * Math.PI * 2,
        });
      }
    }
    return out;
  }

  getNebulaCanvas(sector) {
    const id = sector ? sector.id : 0;
    if (this.nebulaCache.has(id)) return this.nebulaCache.get(id);

    const s = sector || SECTORS[0];
    const off = document.createElement('canvas');
    off.width = WORLD_W;
    off.height = WORLD_H;
    const ctx = off.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    grad.addColorStop(0, s.bgTop);
    grad.addColorStop(1, s.bgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Coarse simplex-noise nebula clouds baked once per sector
    const rng = mulberry32(s.seed);
    const noise2D = createNoise2D(rng);
    const step = 12;
    const [rA, gA, bA] = s.nebulaA;
    const [rB, gB, bB] = s.nebulaB;

    for (let y = 0; y < WORLD_H; y += step) {
      for (let x = 0; x < WORLD_W; x += step) {
        const n1 = noise2D(x * 0.0055, y * 0.0055);
        const n2 = noise2D(x * 0.013 + 7, y * 0.013 - 4);
        const v = n1 * 0.65 + n2 * 0.35;
        if (v > 0.14) {
          const a = Math.min(0.24, (v - 0.14) * 0.28);
          ctx.fillStyle = `rgba(${rA},${gA},${bA},${a.toFixed(3)})`;
          ctx.fillRect(x, y, step + 1, step + 1);
        } else if (v < -0.22) {
          const a = Math.min(0.2, (-0.22 - v) * 0.25);
          ctx.fillStyle = `rgba(${rB},${gB},${bB},${a.toFixed(3)})`;
          ctx.fillRect(x, y, step + 1, step + 1);
        }
      }
    }

    // Subtle distant planet silhouette + planetary ring
    const px = WORLD_W * (0.22 + (id % 2) * 0.56);
    const py = 160 + id * 45;
    const pr = 56 + (id % 3) * 14;
    const pGrad = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, pr * 0.15, px, py, pr);
    pGrad.addColorStop(0, `rgba(${rA},${gA},${bA},0.26)`);
    pGrad.addColorStop(1, 'rgba(10,12,20,0.02)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(id % 2 === 0 ? -0.28 : 0.25);
    ctx.strokeStyle = `rgba(${rB},${gB},${bB},0.20)`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, pr * 1.65, pr * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    this.nebulaCache.set(id, off);
    return off;
  }

  getWingmanSprite() {
    const key = 'wingman_pod';
    if (this.spriteCache.has(key)) return this.spriteCache.get(key);
    const size = 34;
    const scale = 2;
    const off = document.createElement('canvas');
    off.width = size * scale;
    off.height = size * scale;
    const ctx = off.getContext('2d');
    ctx.scale(scale, scale);
    ctx.translate(size / 2, size / 2);

    const g = ctx.createLinearGradient(-8, -10, 8, 10);
    g.addColorStop(0, '#f8fafc');
    g.addColorStop(0.5, '#38bdf8');
    g.addColorStop(1, '#0284c7');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(10, 5);
    ctx.lineTo(6, 10);
    ctx.lineTo(0, 6);
    ctx.lineTo(-6, 10);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(0, -1, 2.4, 0, Math.PI * 2); ctx.fill();

    const entry = { canvas: off, size };
    this.spriteCache.set(key, entry);
    return entry;
  }

  getPlayerSprite(shipId) {
    const key = `player_${shipId}`;
    if (this.spriteCache.has(key)) return this.spriteCache.get(key);
    const ship = getShipById(shipId);
    const size = 64;
    const scale = 2;
    const off = document.createElement('canvas');
    off.width = size * scale;
    off.height = size * scale;
    const ctx = off.getContext('2d');
    ctx.scale(scale, scale);
    ctx.translate(size / 2, size / 2);

    // Metallic hull gradient
    const hullGrad = ctx.createLinearGradient(-18, -20, 18, 20);
    hullGrad.addColorStop(0, '#f8fafc');
    hullGrad.addColorStop(0.35, ship.primary);
    hullGrad.addColorStop(1, ship.secondary);

    ctx.lineJoin = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0f172a';

    if (ship.id === 'twinfang') {
      // Sleek twin-prong interceptor
      ctx.fillStyle = hullGrad;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(10, -24);
      ctx.lineTo(16, -2);
      ctx.lineTo(24, 14);
      ctx.lineTo(11, 16);
      ctx.lineTo(6, 10);
      ctx.lineTo(-6, 10);
      ctx.lineTo(-11, 16);
      ctx.lineTo(-24, 14);
      ctx.lineTo(-16, -2);
      ctx.lineTo(-10, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (ship.id === 'nova') {
      // Heavy armored cruiser
      ctx.fillStyle = hullGrad;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(14, -10);
      ctx.lineTo(26, 6);
      ctx.lineTo(22, 18);
      ctx.lineTo(9, 15);
      ctx.lineTo(0, 20);
      ctx.lineTo(-9, 15);
      ctx.lineTo(-22, 18);
      ctx.lineTo(-26, 6);
      ctx.lineTo(-14, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Classic Viper delta starfighter
      ctx.fillStyle = hullGrad;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(9, -6);
      ctx.lineTo(24, 12);
      ctx.lineTo(19, 18);
      ctx.lineTo(7, 13);
      ctx.lineTo(0, 18);
      ctx.lineTo(-7, 13);
      ctx.lineTo(-19, 18);
      ctx.lineTo(-24, 12);
      ctx.lineTo(-9, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Wing accent stripes
    ctx.fillStyle = ship.accent;
    ctx.fillRect(-15, 4, 6, 4);
    ctx.fillRect(9, 4, 6, 4);

    // Glass canopy
    const glass = ctx.createLinearGradient(-4, -10, 4, 4);
    glass.addColorStop(0, '#e0f2fe');
    glass.addColorStop(1, '#0284c7');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.ellipse(0, -4, 4.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Navigation wingtip lights
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(-20, 12, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath(); ctx.arc(20, 12, 2.2, 0, Math.PI * 2); ctx.fill();

    const entry = { canvas: off, size };
    this.spriteCache.set(key, entry);
    return entry;
  }

  getEnemySprite(type, sectorIdx = 0) {
    const key = `enemy_${type}_${type === 'boss' ? sectorIdx : 0}`;
    if (this.spriteCache.has(key)) return this.spriteCache.get(key);

    const size = type === 'boss' ? 128 : type === 'cruiser' ? 68 : 52;
    const scale = 2;
    const off = document.createElement('canvas');
    off.width = size * scale;
    off.height = size * scale;
    const ctx = off.getContext('2d');
    ctx.scale(scale, scale);
    ctx.translate(size / 2, size / 2);

    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;

    if (type === 'scout') {
      const g = ctx.createLinearGradient(0, -16, 0, 16);
      g.addColorStop(0, '#fb7185');
      g.addColorStop(1, '#be123c');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.lineTo(15, -6);
      ctx.lineTo(7, -15);
      ctx.lineTo(0, -9);
      ctx.lineTo(-7, -15);
      ctx.lineTo(-15, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(0, 1, 4, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'interceptor') {
      const g = ctx.createLinearGradient(0, -18, 0, 18);
      g.addColorStop(0, '#c084fc');
      g.addColorStop(1, '#6b21a8');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.lineTo(18, 2);
      ctx.lineTo(14, -14);
      ctx.lineTo(5, -8);
      ctx.lineTo(-5, -8);
      ctx.lineTo(-14, -14);
      ctx.lineTo(-18, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.ellipse(0, 2, 4, 6, 0, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'cruiser') {
      const g = ctx.createLinearGradient(-22, -18, 22, 18);
      g.addColorStop(0, '#cbd5e1');
      g.addColorStop(0.5, '#64748b');
      g.addColorStop(1, '#334155');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.lineTo(18, 12);
      ctx.lineTo(24, -4);
      ctx.lineTo(14, -20);
      ctx.lineTo(-14, -20);
      ctx.lineTo(-24, -4);
      ctx.lineTo(-18, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.arc(0, 2, 6, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'bonus') {
      // Golden Star Fever bonus target
      const g = ctx.createRadialGradient(-3, -3, 2, 0, 0, 17);
      g.addColorStop(0, '#fef9c3');
      g.addColorStop(0.5, '#f5b93b');
      g.addColorStop(1, '#b45309');
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 16 : 8;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (type === 'boss') {
      const bossPalettes = [
        ['#94a3b8', '#334155', '#38bdf8'], // 0: Dreadnought
        ['#d97706', '#78350f', '#fde047'], // 1: Hive Mother
        ['#a855f7', '#4c1d95', '#38bdf8'], // 2: Orion Prism Core
        ['#ef4444', '#7f1d1d', '#fbbf24'], // 3: Crimson Leviathan
      ];
      const idx = sectorIdx % bossPalettes.length;
      const [c1, c2, core] = bossPalettes[idx];
      const g = ctx.createLinearGradient(0, -40, 0, 40);
      g.addColorStop(0, c1);
      g.addColorStop(1, c2);
      ctx.fillStyle = g;

      if (idx === 1) {
        // Hive Mother: broad hexagonal brood carrier
        ctx.beginPath();
        ctx.moveTo(0, 38);
        ctx.lineTo(36, 20);
        ctx.lineTo(48, -6);
        ctx.lineTo(28, -34);
        ctx.lineTo(-28, -34);
        ctx.lineTo(-48, -6);
        ctx.lineTo(-36, 20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Brood pods
        ctx.fillStyle = '#fef08a';
        [-26, 26].forEach((px) => {
          ctx.beginPath(); ctx.arc(px, 6, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        });
      } else if (idx === 2) {
        // Orion Prism Core: diamond crystal cruiser
        ctx.beginPath();
        ctx.moveTo(0, 44);
        ctx.lineTo(46, 0);
        ctx.lineTo(24, -36);
        ctx.lineTo(0, -42);
        ctx.lineTo(-24, -36);
        ctx.lineTo(-46, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(224,242,254,0.75)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(30, 0); ctx.moveTo(0, -28); ctx.lineTo(0, 30); ctx.stroke();
      } else if (idx === 3) {
        // Crimson Leviathan: spined horned dread-serpent
        ctx.beginPath();
        ctx.moveTo(0, 46);
        ctx.lineTo(18, 22);
        ctx.lineTo(54, 16);
        ctx.lineTo(40, -14);
        ctx.lineTo(50, -30);
        ctx.lineTo(14, -34);
        ctx.lineTo(0, -22);
        ctx.lineTo(-14, -34);
        ctx.lineTo(-50, -30);
        ctx.lineTo(-40, -14);
        ctx.lineTo(-54, 16);
        ctx.lineTo(-18, 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Dreadnought: armored twin-turret battleship
        ctx.beginPath();
        ctx.moveTo(0, 42);
        ctx.lineTo(24, 28);
        ctx.lineTo(52, 8);
        ctx.lineTo(44, -22);
        ctx.lineTo(20, -36);
        ctx.lineTo(-20, -36);
        ctx.lineTo(-44, -22);
        ctx.lineTo(-52, 8);
        ctx.lineTo(-24, 28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-38, 10, 10, 22);
        ctx.fillRect(28, 10, 10, 22);
      }

      // Glowing central core
      ctx.fillStyle = core;
      ctx.beginPath(); ctx.arc(0, 4, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      // Asteroid rock
      const g = ctx.createRadialGradient(-5, -5, 3, 0, 0, 20);
      g.addColorStop(0, '#a8a29e');
      g.addColorStop(1, '#57534e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(14, -12);
      ctx.lineTo(18, 3);
      ctx.lineTo(9, 17);
      ctx.lineTo(-10, 15);
      ctx.lineTo(-18, 2);
      ctx.lineTo(-12, -13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(28,25,23,0.38)';
      ctx.beginPath(); ctx.arc(-4, -3, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(6, 5, 3.2, 0, Math.PI * 2); ctx.fill();
    }

    const entry = { canvas: off, size };
    this.spriteCache.set(key, entry);
    return entry;
  }

  updateStars(dt, speedMult = 1) {
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      s.y += s.speed * speedMult * dt;
      if (s.y > WORLD_H + 4) {
        s.y = -4;
        s.x = (s.x + 137) % WORLD_W;
      }
    }
  }

  render(ctx, game, time) {
    ctx.save();

    // Canvas-only damped shake (DOM HUD buttons never move)
    if (game.shakeTime > 0) {
      const k = Math.min(1, game.shakeTime / Math.max(0.05, game.shakeDuration));
      const amp = game.shakeMag * k;
      ctx.translate((Math.random() - 0.5) * 2 * amp, (Math.random() - 0.5) * 2 * amp);
    }

    // 1. Cached simplex-noise sector nebula
    const neb = this.getNebulaCanvas(game.sector);
    ctx.drawImage(neb, 0, 0, WORLD_W, WORLD_H);

    // 2. 3-layer parallax starfield
    ctx.fillStyle = game.sector?.starTint || '#e2e8f0';
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      ctx.globalAlpha = st.alpha * (0.78 + Math.sin(time * 3 + st.twinkle) * 0.22);
      ctx.fillRect(st.x, st.y, st.size, st.size);
    }
    ctx.globalAlpha = 1;

    // 3. Subtle upper combat boundary cue (below boss spawn zone)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 10]);
    ctx.beginPath();
    ctx.moveTo(16, 152);
    ctx.lineTo(WORLD_W - 16, 152);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4. EMP shockwave rings
    for (const r of game.rings) {
      const k = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = k * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4 * k + 1.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * (1 - k * 0.72), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Boss laser/fan telegraphs (vertical & diagonal 0.9s beams before firing!)
    for (const e of game.enemies) {
      if (e.type !== 'boss' || !e.telegraph) continue;
      const tg = e.telegraph;
      const pct = Math.min(1, tg.t / tg.dur);
      ctx.save();
      if (tg.kind === 'laser' || tg.kind === 'prism_beams') {
        const angles = tg.kind === 'prism_beams' ? (e.phase2 ? [-0.36, 0, 0.36] : [-0.28, 0.28]) : [0];
        for (const a of angles) {
          ctx.save();
          ctx.translate(e.x, e.y + 24);
          ctx.rotate(a);
          const w = 16 + (1 - pct) * 16;
          ctx.fillStyle = `rgba(239, 68, 68, ${(0.12 + pct * 0.26).toFixed(2)})`;
          ctx.fillRect(-w / 2, 0, w, WORLD_H);
          ctx.strokeStyle = `rgba(254, 202, 202, ${(0.45 + pct * 0.5).toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, WORLD_H);
          ctx.stroke();
          ctx.restore();
        }
      } else {
        ctx.strokeStyle = `rgba(245, 185, 59, ${(0.3 + pct * 0.55).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        const count = e.phase2 ? 7 : 5;
        for (let i = 0; i < count; i++) {
          const ang = Math.PI / 2 + ((i - (count - 1) / 2) * 0.24);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y + 22);
          ctx.lineTo(e.x + Math.cos(ang) * 240, e.y + 22 + Math.sin(ang) * 240);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 6. Active boss laser beams (vertical or angled)
    for (const lb of game.bossLasers) {
      const k = Math.max(0, lb.life / lb.maxLife);
      ctx.save();
      ctx.translate(lb.x, lb.y);
      if (lb.angle) ctx.rotate(lb.angle);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.78)';
      ctx.fillRect(-lb.width / 2, 0, lb.width, WORLD_H);
      ctx.fillStyle = 'rgba(255, 245, 220, 0.92)';
      ctx.fillRect(-lb.width * 0.22 * k, 0, lb.width * 0.44 * k, WORLD_H);
      ctx.restore();
    }

    // 7. In-flight pickups & coins
    for (const d of game.drops) {
      ctx.save();
      ctx.translate(d.x, d.y);
      if (d.kind === 'coin') {
        ctx.fillStyle = '#f5b93b';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(-1.5, -3.5, 3, 7);
      } else {
        const pal = {
          spread: ['#38bdf8', 'W'],
          laser: ['#4ade80', 'L'],
          missile: ['#f97316', 'M'],
          shield: ['#60a5fa', 'S'],
          heal: ['#f43f5e', '+'],
          magnet: ['#f5b93b', '×2'],
          emp: ['#a855f7', 'E'],
          wingman: ['#38bdf8', 'D+'],
        }[d.kind] || ['#f5b93b', '★'];
        const pulse = 1 + Math.sin(time * 9 + d.x) * 0.08;
        ctx.scale(pulse, pulse);
        ctx.fillStyle = '#181b23';
        ctx.strokeStyle = pal[0];
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal[0];
        ctx.font = '900 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pal[1], 0, 0.5);
      }
      ctx.restore();
    }

    // 8. Enemies & Bosses (2x baked sprites + 60ms white flash + shield bars)
    for (const e of game.enemies) {
      const sp = this.getEnemySprite(e.type, e.sectorIdx || 0);
      ctx.save();
      ctx.translate(e.x, e.y);
      if (e.type === 'asteroid') ctx.rotate(e.rot || 0);
      if (e.type === 'bonus') ctx.rotate(time * 2.5);
      ctx.drawImage(sp.canvas, -sp.size / 2, -sp.size / 2, sp.size, sp.size);

      // Yellow-red pre-dive telegraph ring on scouts
      if (e.state === 'dive_warn') {
        ctx.strokeStyle = Math.floor(time * 20) % 2 === 0 ? '#f5b93b' : '#ef4444';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // ~60ms white hit flash
      if (e.hitFlash > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 0.92, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Cruiser visible shield bar
      if (e.type === 'cruiser' && e.shieldHp > 0 && e.maxShieldHp > 0) {
        const bw = 38;
        const pct = Math.max(0, e.shieldHp / e.maxShieldHp);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(e.x - bw / 2, e.y - 30, bw, 5);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(e.x - bw / 2 + 1, e.y - 29, (bw - 2) * pct, 3);
      }
    }

    // 9. Player Ship (fixed horizontal rail + pulsing thruster + shield ring + invuln blink)
    const p = game.player;
    const blinkHide = p.invuln > 0 && Math.floor(time * 18) % 2 === 0;
    if (!blinkHide) {
      const pSprite = this.getPlayerSprite(game.activeShipId);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.max(-0.18, Math.min(0.18, p.bank || 0)));

      // Dynamic twin thruster flames (longer when accelerating up ↑, shorter when braking down ↓)
      const thrustBias = Math.max(-0.55, Math.min(0.85, p.thrustY || 0));
      const flameH = Math.max(4, (11 + thrustBias * 9) + Math.sin(time * 34) * 3.5);
      ctx.fillStyle = thrustBias > 0.25 ? '#38bdf8' : '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(-8, 15); ctx.lineTo(-4, 15); ctx.lineTo(-6, 15 + flameH); ctx.closePath();
      ctx.moveTo(4, 15); ctx.lineTo(8, 15); ctx.lineTo(6, 15 + flameH); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = thrustBias > 0.25 ? '#e0f2fe' : '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-7, 15); ctx.lineTo(-5, 15); ctx.lineTo(-6, 15 + flameH * 0.62); ctx.closePath();
      ctx.moveTo(5, 15); ctx.lineTo(7, 15); ctx.lineTo(6, 15 + flameH * 0.62); ctx.closePath();
      ctx.fill();

      ctx.drawImage(pSprite.canvas, -pSprite.size / 2, -pSprite.size / 2, pSprite.size, pSprite.size);

      // Active energy shield bubble
      if (p.shield > 0) {
        ctx.strokeStyle = 'rgba(96, 165, 250, 0.82)';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 27 + Math.sin(time * 8) * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 9b. Wingman escort drones flanking the player ship
    if (game.wingmen > 0) {
      const wSp = this.getWingmanSprite();
      const offsets = game.wingmen >= 2 ? [-36, 36] : [-36];
      for (let i = 0; i < offsets.length; i++) {
        const wx = p.x + offsets[i];
        const wy = p.y + 8 + Math.sin(time * 7 + i * 2) * 3;
        ctx.save();
        ctx.translate(wx, wy);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-1.5, 9, 3, 6 + Math.sin(time * 28 + i) * 2);
        ctx.drawImage(wSp.canvas, -wSp.size / 2, -wSp.size / 2, wSp.size, wSp.size);
        ctx.restore();
      }
    }

    // 9c. Overdrive golden canvas border aura (zero shadowBlur!)
    if (game.overdriveTimer > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(245, 185, 59, ${(0.36 + Math.sin(time * 12) * 0.16).toFixed(2)})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, WORLD_W - 8, WORLD_H - 8);
      ctx.restore();
    }

    // 10. Player bullets & homing missiles
    for (const b of game.bullets) {
      ctx.save();
      ctx.translate(b.x, b.y);
      if (b.kind === 'missile') {
        ctx.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(-2.5, -7, 5, 13);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-1.5, 5, 3, 4);
      } else if (b.overdrive) {
        ctx.fillStyle = '#f5b93b';
        ctx.fillRect(-3.4, -10, 6.8, 20);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(-1.6, -9, 3.2, 18);
      } else if (b.kind === 'laser') {
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(-2.2, -10, 4.4, 20);
        ctx.fillStyle = '#dcfce7';
        ctx.fillRect(-1, -9, 2, 18);
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-2.2, -7, 4.4, 14);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-1, -6, 2, 11);
      }
      ctx.restore();
    }

    // 11. Enemy bullets (high-contrast bright orbs)
    for (const eb of game.enemyBullets) {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, eb.r + 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff1f2';
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, eb.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // 12. Pooled spark/debris particles (zero shadowBlur!)
    for (let i = 0; i < game.particlePool.length; i++) {
      const pt = game.particlePool[i];
      if (!pt.active) continue;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 13. Floating pickup/score texts
    for (const ft of game.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.4));
      ctx.font = '800 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(10, 12, 20, 0.85)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }
}
