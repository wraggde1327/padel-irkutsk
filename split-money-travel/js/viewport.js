/** Высота клавиатуры iOS/Safari из visualViewport. Без Date.now и случайности. */
export function keyboardInset(innerHeight, visual) {
  if (!innerHeight || !visual) return 0;
  const height = Number(visual.height) || 0;
  const offsetTop = Number(visual.offsetTop) || 0;
  return Math.max(0, Math.round(innerHeight - height - offsetTop));
}

/** Пока открыта шторка — не сжимаем приложение, иначе прыгает фон. */
export function appFrameHeight({ overlayOpen, innerHeight, visualHeight }) {
  const layout = Math.round(innerHeight || 0);
  const vis = Math.round(visualHeight || layout || 0);
  return overlayOpen ? layout : vis;
}

/**
 * Блокировать touch/wheel, если жест уйдёт в фон:
 * нет внутреннего скроллера, или он уже у края.
 * goingDown = контент едет вниз (scrollTop растёт).
 */
export function shouldBlockOverscroll({ hasScroller, scrollTop, clientHeight, scrollHeight, goingDown }) {
  if (!hasScroller) return true;
  const top = Number(scrollTop) || 0;
  const view = Number(clientHeight) || 0;
  const full = Number(scrollHeight) || 0;
  const atTop = top <= 0;
  const atBottom = top + view >= full - 1;
  if (atTop && !goingDown) return true;
  if (atBottom && goingDown) return true;
  return false;
}
