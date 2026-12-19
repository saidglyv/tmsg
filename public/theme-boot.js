(function () {
  try {
    var raw = localStorage.getItem('tmsg-settings-cache-v1');
    if (!raw) return;
    var s = JSON.parse(raw);
    var root = document.documentElement;
    if (s.language) root.lang = s.language;
    var mode = s.themeMode || 'dark';
    var isDark =
      mode === 'dark' ||
      mode === 'amoled' ||
      (mode === 'system' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', isDark);
    root.classList.toggle('amoled', mode === 'amoled');
    if (s.accentColor && /^#[0-9a-fA-F]{6}$/.test(s.accentColor)) {
      root.style.setProperty('--primary', s.accentColor);
      root.style.setProperty('--ring', s.accentColor);
      var hex = s.accentColor.slice(1);
      var r = parseInt(hex.slice(0, 2), 16) / 255;
      var g = parseInt(hex.slice(2, 4), 16) / 255;
      var b = parseInt(hex.slice(4, 6), 16) / 255;
      var toLin = function (c) {
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      };
      var lum = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
      var blackContrast = (lum + 0.05) / 0.05;
      var whiteContrast = 1.05 / (lum + 0.05);
      root.style.setProperty('--primary-foreground', blackContrast >= whiteContrast ? '#000000' : '#ffffff');
    }
    if (s.borderRadius === 'sharp') root.style.setProperty('--radius', '0.25rem');
    else if (s.borderRadius === 'soft') root.style.setProperty('--radius', '0.875rem');
    if (s.fontScale === 'sm') root.style.fontSize = '14.5px';
    else if (s.fontScale === 'lg') root.style.fontSize = '17.5px';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.content = mode === 'amoled' ? '#000000' : isDark ? '#0f1115' : '#f8f9fb';
    }
  } catch (_) {}
})();
