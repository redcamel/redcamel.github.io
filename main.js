(function () {
  'use strict';

  var STORAGE_KEY = 'color-scheme';
  var metaColorScheme = document.querySelector('meta[name="color-scheme"]');
  var toggleButton = document.getElementById('theme-toggle');
  var darkMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function getStoredScheme() {
    try {
      var value = localStorage.getItem(STORAGE_KEY);
      return value === 'light' || value === 'dark' ? value : null;
    } catch (e) {
      return null;
    }
  }

  function applyScheme(scheme) {
    if (!metaColorScheme) return;
    metaColorScheme.content = scheme === 'light' || scheme === 'dark' ? scheme : 'light dark';
  }

  function getRenderedScheme() {
    var stored = getStoredScheme();
    if (stored) return stored;
    return darkMediaQuery.matches ? 'dark' : 'light';
  }

  if (toggleButton) {
    toggleButton.addEventListener('click', function () {
      var systemScheme = darkMediaQuery.matches ? 'dark' : 'light';
      var nextScheme = getRenderedScheme() === 'dark' ? 'light' : 'dark';

      if (nextScheme === systemScheme) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch (e) {}
        applyScheme(null);
      } else {
        try {
          localStorage.setItem(STORAGE_KEY, nextScheme);
        } catch (e) {}
        applyScheme(nextScheme);
      }
    });
  }

  window.addEventListener('storage', function (event) {
    if (event.key === STORAGE_KEY) {
      applyScheme(getStoredScheme());
    }
  });

  var yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
})();
