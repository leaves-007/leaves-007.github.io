(() => {
  'use strict';

  const field = document.querySelector('[data-qixia-leaf-field]');
  const foreground = document.querySelector('[data-qixia-leaf-foreground]');
  const toggle = document.querySelector('[data-qixia-leaf-toggle]');
  if (!field || !foreground || !toggle || !field.animate) return;

  const home = field.dataset.qixiaLeafField === 'home';
  const compact = window.matchMedia('(max-width: 600px)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'qixia:environment-leaves:paused';
  const imageRoot = new URL('../images/', document.currentScript.src);
  const leaves = new Set();
  const random = (min, max) => min + Math.random() * (max - min);
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const fullTurn = Math.PI * 2;
  const framesPerLeaf = 48;
  const species = [
    { name: 'maple', image: 'discussion-maple.webp' },
    { name: 'acer', image: 'leaf-acer-palmatum.webp', sway: 1.18 },
    { name: 'acer-gold', image: 'leaf-acer-gold.webp', sway: 1.18 },
    { name: 'ginkgo', image: 'leaf-ginkgo.webp', duration: 1.16 },
    { name: 'trident', image: 'leaf-trident-maple.webp' },
  ];
  const motions = [
    { name: 'glide', duration: [10, 14], drop: [0.67, 1.05], sway: 0.65, tilt: 26, roll: 26, spin: 48 },
    { name: 'flip', duration: [8, 12], drop: [0.53, 0.84], sway: 0.44, tilt: 18, roll: 270, spin: 38 },
    { name: 'turn', duration: [8, 12], drop: [0.56, 0.88], sway: 1.15, tilt: 48, roll: 56, spin: 225 },
    { name: 'skim', duration: [6, 9], drop: [0.09, 0.18], sway: 0.86, tilt: 30, roll: 46, spin: 70 },
  ];
  let userPaused = readPause();
  let allowReducedMotion = false;
  let pageHidden = document.hidden;
  let active = false;
  let spawnTimer;
  let nearCount = 0;
  let motionIndex = Math.floor(Math.random() * motions.length);
  let nearSpeciesIndex = 0;
  let farSpeciesIndex = 0;

  // Each layer cycles the same shuffled sequence from a different offset.
  for (let index = species.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [species[index], species[other]] = [species[other], species[index]];
  }

  function readPause() {
    try {
      return window.localStorage.getItem(storageKey) === 'true';
    } catch {
      return false;
    }
  }

  function motionEnabled() {
    return !userPaused && (!reduced.matches || allowReducedMotion);
  }

  function synchronize() {
    const enabled = motionEnabled();
    toggle.hidden = false;
    toggle.dataset.qixiaLeafState = enabled ? 'running' : 'paused';
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.setAttribute('aria-label', enabled ? '关闭环境飘叶' : '开启环境飘叶');
    toggle.title = toggle.getAttribute('aria-label');
    const shouldRun = enabled && !pageHidden;
    if (active === shouldRun) return;
    active = shouldRun;
    if (!active) {
      window.clearTimeout(spawnTimer);
      for (const leaf of leaves) leaf.animation.pause();
      return;
    }

    if (leaves.size) {
      for (const leaf of leaves) leaf.animation.play();
    } else {
      farSpeciesIndex = nearSpeciesIndex + foregroundLimit();
      for (let index = 0; index < foregroundLimit(); index++) addLeaf(true, index);
      if (home) addLeaf(false, 0);
    }
    scheduleLeaf(home ? random(2500, 4000) : random(4500, 6500));
  }

  function foregroundLimit() {
    return home ? (compact.matches ? 2 : 3) : 1;
  }

  function leafLimit() {
    return home ? (compact.matches ? 3 : 4) : 2;
  }

  function scheduleLeaf(delay) {
    spawnTimer = window.setTimeout(() => {
      if (!active) return;
      if (leaves.size < leafLimit()) addLeaf(nearCount < foregroundLimit());
      scheduleLeaf(home ? random(3000, 5000) : random(5000, 8000));
    }, delay);
  }

  function removeLeaf(leaf) {
    leaves.delete(leaf);
    if (leaf.near) nearCount--;
    leaf.animation.cancel();
    leaf.item.remove();
  }

  function addLeaf(near, seedSlot = null) {
    const small = compact.matches;
    const motion = motions[motionIndex++ % motions.length];
    const kind = species[(near ? nearSpeciesIndex++ : farSpeciesIndex++) % species.length];
    const width = window.innerWidth;
    const height = window.innerHeight;
    const skim = motion.name === 'skim';
    const depth = near ? 'near' : Math.random() < 0.55 ? 'middle' : 'far';
    const size = ({
      near: small ? [25, 43] : [39, 67],
      middle: small ? [19, 31] : [29, 50],
      far: small ? [12, 20] : [17, 30],
    })[depth];
    const diameter = random(...size);
    const edge = small ? 25 : Math.min(150, width * 0.14);
    const edgeOrigin = random(diameter * 0.1, edge);
    const edgeX = Math.random() < 0.5 ? edgeOrigin : width - edgeOrigin;
    const altitude = home && near && seedSlot !== null
      ? (seedSlot + random(0.1, 0.9)) / foregroundLimit() : null;
    const startX = !near ? edgeX : width * random(0.12, 0.88);
    const startY = height * (skim ? random(0.62, 0.80) : altitude === null ? random(-0.06, 0.35) : altitude * 0.6);
    const direction = Math.random() < 0.5 ? -1 : 1;
    const drift = near ? width * random(skim ? 0.14 : 0.055, skim ? 0.38 : 0.25) : random(10, small ? 30 : 90);
    const item = document.createElement('span');
    item.className = 'qixia-environment-leaf';
    item.dataset.leafMotion = motion.name;
    item.dataset.leafDepth = depth;
    item.dataset.leafSpecies = kind.name;
    item.style.setProperty('--leaf-diameter', diameter + 'px');
    item.style.backgroundImage = 'url("' + new URL(kind.image, imageRoot).href + '")';
    (near ? foreground : field).append(item);

    const duration = random(...motion.duration) * (kind.duration ?? 1);
    const motionPath = {
      near, motion, direction, width, duration,
      startX, startY,
      drop: height * random(...motion.drop) * (near && !skim ? random(0.59, 0.82) : 1),
      drift: direction * drift,
      amplitude: random(small ? 8 : 15, small ? 21 : 51) * motion.sway * (kind.sway ?? 1),
      phase: random(0, fullTurn),
      breeze: small ? 5 : 13,
      angle: random(-55, 55),
      opacity: depth === 'far' ? random(0.38, 0.63) : random(0.76, 0.96),
    };
    // Sample the curved path once. The browser interpolates transform and opacity.
    const keyframes = Array.from({ length: framesPerLeaf + 1 }, (_, index) =>
      samplePath(motionPath, index / framesPerLeaf)
    );
    const animation = item.animate(keyframes, { duration: duration * 1000 });
    if (seedSlot !== null) animation.currentTime = random(900, 2700);
    const leaf = { item, near, animation };
    leaves.add(leaf);
    if (near) nearCount++;
    animation.onfinish = () => {
      if (leaves.has(leaf)) removeLeaf(leaf);
    };
  }

  function samplePath(leaf, progress) {
    const { duration, motion, direction, phase } = leaf;
    const age = progress * duration;
    const sway = progress * fullTurn + phase;
    const swing = Math.sin(sway);
    const breeze = Math.sin(phase + age * 0.63) * leaf.breeze;
    const sweep = motion.name === 'skim' ? Math.sin(progress * Math.PI) : progress;
    const x = leaf.startX + leaf.drift * sweep + swing * leaf.amplitude + breeze;
    const lift = motion.name === 'skim' ? sweep * 28 : Math.cos(sway * 1.3) * leaf.amplitude * 0.22;
    const y = leaf.startY + leaf.drop * (progress * (0.77 + 0.23 * progress)) - lift;
    const turn = leaf.angle + direction * motion.spin * progress + swing * motion.tilt;
    const roll = motion.name === 'flip' ? direction * motion.roll * progress + 18 * swing : motion.roll * Math.sin(sway * 0.85);
    const fade = clamp(age / 0.8) * clamp((duration - age) / 1.6);
    const distanceFromEdge = Math.min(x, leaf.width - x) / leaf.width;
    const paper = clamp((distanceFromEdge - 0.045) / 0.095);
    const shade = leaf.near ? 1 - paper * (home ? 0.35 : 0.52) : 1;
    return {
      opacity: leaf.opacity * fade * shade,
      transform: `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) rotateZ(${turn.toFixed(1)}deg) rotateY(${roll.toFixed(1)}deg)`,
    };
  }

  toggle.addEventListener('click', () => {
    userPaused = motionEnabled();
    allowReducedMotion = !userPaused && reduced.matches;
    if (userPaused) {
      for (const leaf of leaves) removeLeaf(leaf);
    }
    try {
      window.localStorage.setItem(storageKey, String(userPaused));
    } catch {
      // Keep the choice for this page when storage is unavailable.
    }
    synchronize();
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey) return;
    userPaused = readPause();
    if (userPaused) {
      for (const leaf of leaves) removeLeaf(leaf);
    }
    synchronize();
  });
  document.addEventListener('visibilitychange', () => {
    pageHidden = document.hidden;
    synchronize();
  });
  window.addEventListener('pagehide', () => {
    pageHidden = true;
    synchronize();
  });
  window.addEventListener('pageshow', () => {
    pageHidden = document.hidden;
    synchronize();
  });
  reduced.addEventListener('change', () => {
    allowReducedMotion = false;
    if (reduced.matches) {
      for (const leaf of leaves) removeLeaf(leaf);
    }
    synchronize();
  });

  compact.addEventListener('change', () => {
    const nearLimit = foregroundLimit();
    const totalLimit = leafLimit();
    for (const leaf of Array.from(leaves).reverse()) {
      if (leaf.near ? nearCount > nearLimit : leaves.size > totalLimit) removeLeaf(leaf);
    }
  });

  synchronize();
})();

