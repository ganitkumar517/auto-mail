'use strict';

(function () {
  if (typeof window.__autoMailCleanup === 'function') {
    window.__autoMailCleanup();
  }

  const overlay = document.createElement('div');
  overlay.id = 'automail-capture-overlay';

  const box = document.createElement('div');
  box.id = 'automail-capture-box';

  const sizeLabel = document.createElement('span');
  sizeLabel.id = 'automail-capture-size';
  box.appendChild(sizeLabel);

  const toolbar = document.createElement('div');
  toolbar.id = 'automail-capture-toolbar';

  const hint = document.createElement('span');
  hint.textContent = 'Drag to mark job description & email area • Esc to cancel';

  const cancelBtn = document.createElement('button');
  cancelBtn.id = 'automail-capture-cancel';
  cancelBtn.type = 'button';
  cancelBtn.textContent = 'Cancel';

  toolbar.appendChild(hint);
  toolbar.appendChild(cancelBtn);
  overlay.appendChild(box);
  overlay.appendChild(toolbar);
  document.documentElement.appendChild(overlay);

  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let currentRect = null;

  function cleanup() {
    document.removeEventListener('keydown', onKeyDown, true);
    overlay.removeEventListener('mousedown', onMouseDown, true);
    window.removeEventListener('mousemove', onMouseMove, true);
    window.removeEventListener('mouseup', onMouseUp, true);
    if (overlay.parentNode) {
      overlay.parentNode.removeChild(overlay);
    }
    delete window.__autoMailCleanup;
  }

  window.__autoMailCleanup = cleanup;

  function cancelSelection() {
    cleanup();
    chrome.runtime.sendMessage({ type: 'AREA_CANCELLED' }).catch(() => {});
  }

  function updateBox(clientX, clientY) {
    const x = Math.min(startX, clientX);
    const y = Math.min(startY, clientY);
    const width = Math.abs(clientX - startX);
    const height = Math.abs(clientY - startY);
    currentRect = { x, y, width, height };

    box.style.display = 'block';
    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
    box.style.width = `${width}px`;
    box.style.height = `${height}px`;
    sizeLabel.textContent = `${Math.round(width)} × ${Math.round(height)}`;
  }

  function onMouseDown(event) {
    if (event.target === cancelBtn || toolbar.contains(event.target)) return;
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    isDragging = true;
    startX = event.clientX;
    startY = event.clientY;
    overlay.style.background = 'transparent';
    updateBox(event.clientX, event.clientY);
  }

  function onMouseMove(event) {
    if (!isDragging) return;
    event.preventDefault();
    updateBox(event.clientX, event.clientY);
  }

  function onMouseUp(event) {
    if (!isDragging) return;
    isDragging = false;
    event.preventDefault();
    updateBox(event.clientX, event.clientY);

    if (!currentRect || currentRect.width < 12 || currentRect.height < 12) {
      cancelSelection();
      return;
    }

    const finalRect = {
      x: currentRect.x,
      y: currentRect.y,
      width: currentRect.width,
      height: currentRect.height,
      devicePixelRatio: window.devicePixelRatio || 1,
    };

    // Remove the overlay completely and wait two frames before capturing the tab.
    cleanup();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        chrome.runtime.sendMessage({ type: 'AREA_SELECTED', rect: finalRect }).catch(() => {});
      });
    });
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelSelection();
    }
  }

  cancelBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    cancelSelection();
  });

  document.addEventListener('keydown', onKeyDown, true);
  overlay.addEventListener('mousedown', onMouseDown, true);
  window.addEventListener('mousemove', onMouseMove, true);
  window.addEventListener('mouseup', onMouseUp, true);
})();
