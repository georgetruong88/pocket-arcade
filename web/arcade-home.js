// Floating home button injected into each game page: returns to the arcade menu.
(function () {
  function addHomeButton() {
    var btn = document.createElement('a');
    btn.href = '../../index.html';
    btn.textContent = '⌂';
    btn.setAttribute('aria-label', 'Back to arcade menu');
    btn.style.cssText = [
      'position:fixed',
      'top:calc(env(safe-area-inset-top, 10px) + 6px)',
      'left:10px',
      'z-index:99999',
      'width:38px', 'height:38px',
      'display:flex', 'align-items:center', 'justify-content:center',
      'font-size:22px', 'line-height:1',
      'color:rgba(255,255,255,.85)',
      'background:rgba(0,0,0,.35)',
      'border:1px solid rgba(255,255,255,.25)',
      'border-radius:50%',
      'text-decoration:none',
      '-webkit-tap-highlight-color:transparent'
    ].join(';');
    document.body.appendChild(btn);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addHomeButton);
  } else {
    addHomeButton();
  }
})();
