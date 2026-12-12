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
