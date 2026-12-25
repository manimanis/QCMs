(function () {
  let actionSequence = 0;

  window.markActionFragment = function (scope, action) {
    const invocation = Date.now().toString(36) + '-' + (++actionSequence).toString(36);
    const parts = ['action', scope, action, invocation].concat(Array.prototype.slice.call(arguments, 2));
    const fragment = '#' + parts.map(part => encodeURIComponent(String(part == null ? '' : part))).join('/');
    window.history.replaceState(null, '', window.location.pathname + window.location.search + fragment);
    return fragment;
  };
})();