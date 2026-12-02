(() => {
  const clock = document.getElementById('home-site-clock');
  if (!clock) return;

  const value = clock.querySelector('.home-site-clock-value');
  const start = Date.parse('2026-05-02T00:00:00+08:00');
  let interval;

  function updateClock() {
    const elapsed = Math.max(0, Math.floor((Date.now() - start) / 1000));
    const days = Math.floor(elapsed / 86400);
    const hours = Math.floor(elapsed / 3600) % 24;
    const minutes = Math.floor(elapsed / 60) % 60;
    const seconds = elapsed % 60;
    value.textContent = `${days} 天 ${String(hours).padStart(2, '0')} 小时 ${String(minutes).padStart(2, '0')} 分 ${String(seconds).padStart(2, '0')} 秒`;
    clock.hidden = false;
  }

  function stopClock() {
    window.clearInterval(interval);
  }

  function synchronizeClock() {
    stopClock();
    if (document.hidden) return;
    updateClock();
    interval = window.setInterval(updateClock, 1000);
  }

  synchronizeClock();
  document.addEventListener('visibilitychange', synchronizeClock);
  window.addEventListener('pagehide', stopClock);
  window.addEventListener('pageshow', synchronizeClock);
})();
