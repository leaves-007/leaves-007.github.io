(function () {
  'use strict';
  var script = document.currentScript;
  var formulas = Array.prototype.slice.call(document.querySelectorAll('.math'));
  var status = document.createElement('div');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.className = 'formula-status';
  var timer = setTimeout(function () {
    status.textContent = '公式排版中';
    document.body.insertAdjacentElement('afterbegin', status);
  }, 350);
  var timeout = setTimeout(finish, 15000);

  function finish() {
    clearTimeout(timer);
    clearTimeout(timeout);
    status.textContent = '';
    status.hidden = true;
  }

  function fallback() {
    if (window.MathJax && window.MathJax.startup) return;
    window.MathJax = {
      startup: {
        ready: function () {
          MathJax.startup.defaultReady();
          MathJax.startup.promise.then(finish, finish);
        }
      }
    };
    var renderer = document.createElement('script');
    renderer.src = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg-full.js';
    renderer.onerror = finish;
    document.head.appendChild(renderer);
  }

  function useCache(data) {
    if (!data || !Array.isArray(data.source) || !Array.isArray(data.formulas) ||
        typeof data.styles !== 'string' || typeof data.cache !== 'string' ||
        data.source.length !== formulas.length ||
        data.formulas.length !== formulas.length ||
        formulas.some(function (formula, index) {
          return formula.textContent !== data.source[index] ||
            typeof data.formulas[index] !== 'string';
        })) {
      throw new Error('Formula cache does not match this page');
    }
    var style = document.createElement('style');
    style.textContent = data.styles;
    document.head.appendChild(style);
    document.body.insertAdjacentHTML('afterbegin', data.cache);
    formulas.forEach(function (formula, index) {
      formula.setAttribute('data-tex', data.source[index]);
      formula.innerHTML = data.formulas[index];
    });
    finish();
  }

  var cache = document.createElement('script');
  cache.src = new URL('formula-' + script.dataset.cache + '.js', script.src).href;
  cache.onerror = fallback;
  cache.onload = function () {
    if (typeof DecompressionStream !== 'function') {
      fallback();
      return;
    }
    Promise.resolve().then(function () {
      var binary = atob(window.qixiaFormulaCache);
      var bytes = Uint8Array.from(binary, function (character) {
        return character.charCodeAt(0);
      });
      var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(stream).arrayBuffer();
    }).then(function (buffer) {
      var json = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
      useCache(JSON.parse(json));
    }).catch(fallback);
  };
  document.head.appendChild(cache);
}());
