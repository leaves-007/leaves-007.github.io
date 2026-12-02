const search = document.querySelector('[data-resource-search]');
const form = search.querySelector('form');
const statusLine = search.querySelector('[role="status"]');
const results = search.querySelector('.qixia-search-results');
const input = form.elements.q;
const type = form.elements.type;
const params = new URLSearchParams(window.location.search);
const allowedTypes = new Set(Array.from(type.options, (option) => option.value));
input.value = params.get('q') || '';
type.value = allowedTypes.has(params.get('type')) ? params.get('type') : '';

const normalize = (text) => (text || '').normalize('NFKC').toLowerCase();
const indexes = new Map();
let resultRevision = 0;

function loadIndex(url) {
  if (!indexes.has(url)) {
    const request = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error('Search index unavailable');
        return response.json();
      })
      .then((data) => url === search.dataset.index ? data.map((entry) => ({
        ...entry,
        normalizedTitle: normalize(entry.title),
        searchable: normalize([entry.title, entry.section, entry.description, entry.text].join(' ')),
      })) : data)
      .catch((error) => {
        indexes.delete(url);
        throw error;
      });
    indexes.set(url, request);
  }
  return indexes.get(url);
}

function createResult({ title, path, type, section, description }) {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = path;
  link.textContent = title;
  const meta = document.createElement('span');
  meta.className = 'qixia-result-meta';
  meta.textContent = section ? `${type} · ${section}` : type;
  item.append(link, meta);
  if (description) {
    const summary = document.createElement('p');
    summary.textContent = description;
    item.append(summary);
  }
  return item;
}

async function showResults() {
  const revision = ++resultRevision;
  const words = normalize(input.value).trim().split(/\s+/).filter(Boolean);
  const filter = type.value;
  const url = words.length ? search.dataset.index : search.dataset.catalog;
  if (!indexes.has(url)) statusLine.textContent = '正在加载资源索引…';
  try {
    const entries = await loadIndex(url);
    if (revision !== resultRevision) return;
    let matches = entries.filter((entry) => (!filter || filter === entry.type) && words.every((word) => entry.searchable.includes(word)));
    if (words.length) {
      matches = matches
        .map((entry) => ({ entry, score: words.filter((word) => entry.normalizedTitle.includes(word)).length }))
        .sort((a, b) => b.score - a.score)
        .map(({ entry }) => entry);
    }
    statusLine.textContent = matches.length ? `${matches.length} 个结果` : '没有找到结果。试试更短的关键词，或切换资源类型。';
    results.replaceChildren(...matches.map(createResult));
  } catch {
    if (revision !== resultRevision) return;
    statusLine.textContent = '暂时无法加载搜索索引，请重试。';
    results.replaceChildren();
  }
}

function updateSearch() {
  const url = new URL(window.location.href);
  const query = input.value.trim();
  if (query) url.searchParams.set('q', query);
  else url.searchParams.delete('q');
  if (type.value) url.searchParams.set('type', type.value);
  else url.searchParams.delete('type');
  window.history.replaceState(null, '', url);
  showResults();
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  updateSearch();
});
type.addEventListener('change', updateSearch);

showResults();
