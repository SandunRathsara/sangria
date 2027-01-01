/* Sangria theme bootstrap. Same-origin classic script loaded before styles.
   Reads localStorage key "sangria.theme" (dark | light | system) and applies
   data-theme plus the meta theme-color. No inline script (SEC-9). */
(function () {
  var STORAGE_KEY = 'sangria.theme';
  var COLORS = { dark: '#111113', light: '#ffffff' };

  function readTheme() {
    try {
      var value = window.localStorage.getItem(STORAGE_KEY);
      if (value === 'dark' || value === 'light') return value;
    } catch {
      /* localStorage can be unavailable; fall back to system. */
    }
    return 'system';
  }

  function prefersLight() {
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: light)').matches
    );
  }

  function resolved(theme) {
    if (theme === 'dark' || theme === 'light') return theme;
    return prefersLight() ? 'light' : 'dark';
  }

  function updateThemeColor(theme) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', COLORS[resolved(theme)]);
  }

  function applyTheme(requested) {
    var theme =
      requested === 'dark' || requested === 'light' || requested === 'system'
        ? requested
        : readTheme();
    var root = document.documentElement;
    if (theme === 'dark' || theme === 'light') {
      root.dataset.theme = theme;
    } else {
      root.removeAttribute('data-theme');
    }
    updateThemeColor(theme);
    return theme;
  }

  function setTheme(theme) {
    try {
      if (theme === 'dark' || theme === 'light') {
        window.localStorage.setItem(STORAGE_KEY, theme);
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      /* Ignore storage failures; the in-memory theme still applies. */
    }
    return applyTheme(theme === 'dark' || theme === 'light' ? theme : 'system');
  }

  applyTheme(readTheme());

  if (typeof window.matchMedia === 'function') {
    var media = window.matchMedia('(prefers-color-scheme: light)');
    var onSystemChange = function () {
      var current = readTheme();
      if (current === 'system') updateThemeColor('system');
    };
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onSystemChange);
    } else if (typeof media.addListener === 'function') {
      media.addListener(onSystemChange);
    }
  }

  window.addEventListener('storage', function (event) {
    if (event.key === STORAGE_KEY) applyTheme(readTheme());
  });

  window.sangriaTheme = {
    apply: function () {
      return applyTheme(readTheme());
    },
    set: setTheme,
    read: readTheme,
    refreshThemeColor: function () {
      updateThemeColor(readTheme());
    },
  };
})();
