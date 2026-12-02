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
  const fragments = new Set();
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
      for (const fragment of fragments) fragment.animation.pause();
      return;
    }

    for (const fragment of fragments) fragment.animation.play();
    if (leaves.size) {
      for (const leaf of leaves) leaf.animation.play();
    } else {
      farSpeciesIndex = nearSpeciesIndex + foregroundLimit();
      for (let index = 0; index < foregroundLimit(); index++) addLeaf(true);
      if (home) addLeaf(false);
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

  function addLeaf(near) {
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
    const direction = Math.random() < 0.5 ? -1 : 1;
    const edgeOffset = diameter + (small ? 30 : 80);
    const startX = skim
      ? (direction > 0 ? -edgeOffset : width + edgeOffset)
      : width * random(0.05, 0.95);
    const startY = skim ? height * random(0.62, 0.80) : -diameter * 1.6 - 20;
    const drift = skim ? width * random(0.16, 0.38)
      : near ? width * random(0.055, 0.25) : random(10, small ? 30 : 90);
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
      drop: skim ? height * random(...motion.drop) : height * random(1.15, 1.35) + diameter,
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
    const leaf = { item, near, animation, motionPath, diameter };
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
    const shade = leaf.near ? 1 - paper * (compact.matches ? 0.2 : home ? 0.35 : 0.52) : 1;
    return {
      opacity: leaf.opacity * fade * shade,
      transform: `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) rotateZ(${turn.toFixed(1)}deg) rotateY(${roll.toFixed(1)}deg)`,
    };
  }

  // Clip a square against one side of the swipe line in leaf-local coordinates.
  function clipHalf(points, a, b, side) {
    const distance = (point) => side * ((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x));
    const result = [];
    for (let index = 0; index < points.length; index++) {
      const current = points[index];
      const previous = points[(index + points.length - 1) % points.length];
      const currentDistance = distance(current);
      const previousDistance = distance(previous);
      if ((currentDistance >= 0) !== (previousDistance >= 0)) {
        const ratio = previousDistance / (previousDistance - currentDistance);
        result.push({
          x: previous.x + (current.x - previous.x) * ratio,
          y: previous.y + (current.y - previous.y) * ratio,
        });
      }
      if (currentDistance >= 0) result.push(current);
    }
    return result;
  }

  function polygonArea(points) {
    return Math.abs(points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length];
      return sum + point.x * next.y - next.x * point.y;
    }, 0)) / 2;
  }

  function cutLeaf(leaf, start, end) {
    const style = getComputedStyle(leaf.item);
    const opacity = Number(style.opacity);
    if (opacity < 0.12 || style.transform === 'none') return;
    const matrix = new DOMMatrix(style.transform);
    const determinant = matrix.m11 * matrix.m22 - matrix.m12 * matrix.m21;
    if (Math.abs(determinant) < 0.15) return;
    const local = (point) => {
      const origin = leaf.diameter / 2;
      const x = point.x - origin - matrix.m41;
      const y = point.y - origin - matrix.m42;
      return {
        x: ((matrix.m22 * x - matrix.m21 * y) / determinant + origin) / leaf.diameter * 100,
        y: ((matrix.m11 * y - matrix.m12 * x) / determinant + origin) / leaf.diameter * 100,
      };
    };
    const a = local(start);
    const b = local(end);
    if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 1) return;
    const projection = Math.max(0, Math.min(1, ((50 - a.x) * dx + (50 - a.y) * dy) / (length * length)));
    if (Math.hypot(a.x + projection * dx - 50, a.y + projection * dy - 50) > 34) return;

    const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
    const halves = [clipHalf(square, a, b, 1), clipHalf(square, a, b, -1)];
    const areas = halves.map(polygonArea);
    if (Math.min(...areas) < 800) return;
    const progress = Math.max(0, Math.min(1, Number(leaf.animation.currentTime) / (leaf.motionPath.duration * 1000)));
    const previous = Math.max(0, progress - 0.005);
    const pathMatrix = (position) => new DOMMatrix(samplePath(leaf.motionPath, position).transform.replace(
      'translate(-50%,-50%)', `translate(${-leaf.diameter / 2}px,${-leaf.diameter / 2}px)`
    ));
    const currentMatrix = pathMatrix(progress);
    const previousMatrix = pathMatrix(previous);
    const elapsed = (progress - previous) * leaf.motionPath.duration;
    const velocityX = elapsed ? (currentMatrix.m41 - previousMatrix.m41) / elapsed : 0;
    const velocityY = elapsed ? (currentMatrix.m42 - previousMatrix.m42) / elapsed : 0;
    const swipeLength = Math.hypot(end.x - start.x, end.y - start.y);
    const normalX = -(end.y - start.y) / swipeLength;
    const normalY = (end.x - start.x) / swipeLength;
    const lifetime = 1.8;
    const impulse = 100;
    const total = areas[0] + areas[1];
    const parent = leaf.item.parentElement;
    const background = leaf.item.style.backgroundImage;
    const transform = style.transform;
    removeLeaf(leaf);
    halves.forEach((polygon, index) => {
      const fragment = document.createElement('span');
      fragment.className = 'qixia-environment-leaf qixia-leaf-fragment';
      fragment.style.setProperty('--leaf-diameter', leaf.diameter + 'px');
      fragment.style.backgroundImage = background;
      fragment.style.clipPath = `polygon(${polygon.map((point) => `${point.x.toFixed(2)}% ${point.y.toFixed(2)}%`).join(',')})`;
      parent.append(fragment);
      const separation = (index === 0 ? 1 : -1) * impulse * areas[1 - index] / total;
      const fragmentVelocityX = velocityX + normalX * separation;
      const fragmentVelocityY = velocityY + normalY * separation;
      const position = (fraction) => {
        const x = fragmentVelocityX * lifetime * fraction;
        const y = fragmentVelocityY * lifetime * fraction + 90 * fraction * fraction;
        return `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) ${transform}`;
      };
      const animation = fragment.animate([
        { transform, opacity },
        { transform: position(0.5), opacity: opacity * 0.7 },
        { transform: position(1), opacity: 0 },
      ], { duration: lifetime * 1000, easing: 'linear' });
      const entry = { item: fragment, animation };
      fragments.add(entry);
      animation.onfinish = () => {
        fragments.delete(entry);
        fragment.remove();
      };
    });
  }

  let previousPointer;
  function swipe(point) {
    if (!active) return;
    const previous = previousPointer;
    if (!previous || point.time - previous.time > 250) {
      previousPointer = point;
      return;
    }
    if (Math.hypot(point.x - previous.x, point.y - previous.y) < 2) return;
    previousPointer = point;
    for (const leaf of leaves) cutLeaf(leaf, previous, point);
  }
  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    swipe({ x: event.clientX, y: event.clientY, time: event.timeStamp });
  }, { passive: true });
  window.addEventListener('pointerout', (event) => {
    if (!event.relatedTarget) previousPointer = null;
  });
  window.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1) {
      previousPointer = null;
      return;
    }
    const touch = event.touches[0];
    previousPointer = { x: touch.clientX, y: touch.clientY, time: event.timeStamp };
  }, { passive: true });
  window.addEventListener('touchmove', (event) => {
    if (event.touches.length !== 1) {
      previousPointer = null;
      return;
    }
    const touch = event.touches[0];
    swipe({ x: touch.clientX, y: touch.clientY, time: event.timeStamp });
  }, { passive: true });
  window.addEventListener('touchend', () => { previousPointer = null; }, { passive: true });
  window.addEventListener('touchcancel', () => { previousPointer = null; }, { passive: true });

  function clearFragments() {
    for (const fragment of fragments) {
      fragment.animation.cancel();
      fragment.item.remove();
    }
    fragments.clear();
  }

  toggle.addEventListener('click', () => {
    userPaused = motionEnabled();
    allowReducedMotion = !userPaused && reduced.matches;
    if (userPaused) {
      for (const leaf of leaves) removeLeaf(leaf);
      clearFragments();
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
      clearFragments();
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
      clearFragments();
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

