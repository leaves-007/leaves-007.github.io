const script = document.querySelector('script[type="module"][data-server-url]');
const serverURL = script.dataset.serverUrl.replace(/\/+$/, '');
const path = window.location.pathname.replace(/\/index\.html$/i, '/');
const siteCounterPath = '/_qixia/site-pageviews/';
const language = 'zh-CN';
const walineClientURL = 'https://cdn.jsdelivr.net/npm/@waline/client@3.16.3/dist/';

async function recordView(counterPath, counter) {
  try {
    const response = await fetch(`${serverURL}/api/article?lang=${language}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: counterPath, type: 'time', action: 'inc' }),
    });
    if (!response.ok) return;

    const { data } = await response.json();
    const total = data?.[0]?.time;
    if (counter && Number.isSafeInteger(total) && total >= 0) {
      counter.textContent = total.toLocaleString(language);
      counter.parentElement.hidden = false;
    }
  } catch {
    // Reading remains available when the statistics service is offline.
  }
}

function loadWalineStylesheet() {
  const href = `${walineClientURL}waline.css`;
  if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) return;

  return new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
    document.head.append(link);
  });
}

function guardRapidLikes(section) {
  const pending = new WeakSet();
  function guard(event) {
    const target = event.target.closest('.wl-like, .wl-reaction-item');
    if (!target || !section.contains(target)) return;
    if (event.type === 'keydown' &&
        (!target.classList.contains('wl-reaction-item') || !['Enter', ' '].includes(event.key))) return;
    if (pending.has(target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    pending.add(target);
    target.setAttribute('aria-busy', 'true');
    const started = performance.now();
    let timer;
    const observer = new MutationObserver(() => {
      observer.disconnect();
      clearTimeout(timer);
      timer = setTimeout(release, Math.max(0, 500 - (performance.now() - started)));
    });
    function release() {
      observer.disconnect();
      pending.delete(target);
      target.removeAttribute('aria-busy');
    }
    observer.observe(target, { attributes: true, attributeFilter: ['aria-label', 'aria-pressed'] });
    timer = setTimeout(release, 10000);
  }
  section.addEventListener('click', guard, true);
  section.addEventListener('keydown', guard, true);
}

async function loadDiscussions(section) {
  const status = section.querySelector('[data-discussions-status]');
  const likes = section.hasAttribute('data-article-likes');
  try {
    const [{ init }] = await Promise.all([
      import(`${walineClientURL}waline.js`),
      loadWalineStylesheet(),
    ]);
    init({
      el: section.querySelector('[data-discussions-widget]'),
      serverURL,
      path,
      lang: language,
      login: 'disable',
      meta: ['nick'],
      requiredMeta: ['nick'],
      reaction: likes ? [new URL('../images/leaf-acer-palmatum.webp', import.meta.url).href] : false,
      locale: {
        reactionTitle: '喜欢这篇文章？',
        reaction0: '点赞',
        like: '点赞',
        cancelLike: '取消点赞',
        placeholder: likes ? '写下你的评论，审核通过后会公开显示。' : '写下你的留言，审核通过后会公开显示。',
      },
      imageUploader: false,
      search: false,
      wordLimit: 1500,
      noRss: true,
    });
    status.hidden = true;
  } catch {
    status.textContent = '互动区暂时无法加载，请稍后刷新重试。';
  }
}

function deferDiscussions(section) {
  const panel = section.querySelector('[data-public-discussions]') ?? section;
  let observer;
  let started = false;

  function start() {
    if (started || panel.hidden) return;
    started = true;
    observer?.disconnect();
    window.removeEventListener('hashchange', loadForHash);
    section.removeEventListener('change', loadForPublicSelection);
    void loadDiscussions(section);
  }

  function loadForHash() {
    // Waline uses the comment's object ID as the fragment target.
    if (/^#(?:discussions|waline|\d+|[\da-f]{24})$/i.test(window.location.hash)) start();
  }

  function loadForPublicSelection(event) {
    if (event.target.value === 'public' && event.target.closest('[data-guestbook-visibility]')) start();
  }

  window.addEventListener('hashchange', loadForHash);
  section.addEventListener('change', loadForPublicSelection);
  if (typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) start();
    }, { rootMargin: '320px 0px' });
    observer.observe(panel);
  } else {
    start();
  }
  loadForHash();
}

function setupGuestbookVisibility(section) {
  const choices = section.querySelector('[data-guestbook-visibility]');
  if (!choices) return;

  const publicPanel = section.querySelector('[data-public-discussions]');
  const form = section.querySelector('[data-private-guestbook]');
  const status = form.querySelector('[data-private-status]');
  const submit = form.querySelector('button[type="submit"]');
  const { nickname, message } = form.elements;
  let previousPayload;
  let requestId;

  function showSelectedForm() {
    const isPrivate = choices.querySelector('input:checked').value === 'private';
    publicPanel.hidden = isPrivate;
    form.hidden = !isPrivate;
  }

  showSelectedForm();
  choices.hidden = false;
  choices.addEventListener('change', showSelectedForm);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const nick = nickname.value.trim();
    const text = message.value.trim();
    if (!nick || !text) {
      status.textContent = '请填写昵称和留言。';
      return;
    }

    const payload = JSON.stringify({ nickname: nick, message: text });
    if (previousPayload !== payload) requestId = crypto.randomUUID();
    previousPayload = payload;
    submit.disabled = nickname.readOnly = message.readOnly = true;
    status.textContent = '正在发送…';

    try {
      const response = await fetch(`${serverURL}/api/qixia/private-guestbook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: requestId, nickname: nick, message: text }),
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 429) {
        status.textContent = '发送太频繁，请稍后重试。';
        return;
      }
      if (!response.ok || (await response.json()).ok !== true) throw new Error('Submission failed');
      form.reset();
      previousPayload = undefined;
      status.textContent = '已发送，仅 Leaves 可见。';
    } catch {
      status.textContent = '暂时无法确认是否送达。草稿仍在，可以重试。';
    } finally {
      submit.disabled = nickname.readOnly = message.readOnly = false;
    }
  });
}

const discussions = document.querySelector('[data-qixia-discussions]');
const pageCounter = document.querySelector('[data-qixia-pageviews]');
void recordView(siteCounterPath, document.querySelector('[data-qixia-siteviews]'));
if (pageCounter || script.hasAttribute('data-count-page')) void recordView(path, pageCounter);
if (discussions) {
  guardRapidLikes(discussions);
  setupGuestbookVisibility(discussions);
  deferDiscussions(discussions);
}
