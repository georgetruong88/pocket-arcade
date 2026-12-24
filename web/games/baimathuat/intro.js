// ==========================================================================
// TRÒ CHƠI BÀI MA THUẬT — splash intro video
// ==========================================================================

(function () {
  const overlay = document.getElementById('intro-overlay');
  const vid = document.getElementById('intro-video');
  if (!overlay || !vid) return;

  let done = false;
  function finish() {
    if (done) return;
    done = true;
    if (typeof Audio2 !== 'undefined') {
      Audio2.init();
      Audio2.playIntroSting();
    }
    overlay.classList.add('fade-out');
    setTimeout(() => overlay.remove(), 500);
  }

  vid.addEventListener('ended', finish);
  vid.addEventListener('error', finish);
  overlay.addEventListener('click', finish);
  vid.play().catch(() => {
    vid.muted = true;
    vid.play().catch(finish);
  });
})();
