(function () {
  var theme = 'dark';
  try {
    var saved = JSON.parse(localStorage.getItem('fumble-theme'));
    if (
      saved &&
      saved.state &&
      ['dark', 'light', 'system'].indexOf(saved.state.theme) >= 0
    )
      theme = saved.state.theme;
  } catch (error) {
    theme = 'dark';
  }
  if (theme === 'system')
    theme =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark';
  document.documentElement.dataset.theme = theme;
})();
