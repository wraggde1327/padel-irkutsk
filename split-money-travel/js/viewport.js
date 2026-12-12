/** Высота клавиатуры iOS/Safari из visualViewport. Без Date.now и случайности. */
export function keyboardInset(innerHeight, visual, restHeight = 0) {
  if (!visual) return 0;
  const height = Number(visual.height) || 0;
  const offsetTop = Number(visual.offsetTop) || 0;
  const layout = Math.max(Number(innerHeight) || 0, Number(restHeight) || 0, height + offsetTop);
  return Math.max(0, Math.round(layout - offsetTop - height));
}

/**
 * Дополнительный запас под панель аксессуаров Safari не нужен:
 * visualViewport.height уже ужат с учётом клавиатуры, подсказок и ^v✓.
 * Зазор шторки — только 8–12px в CSS, без вычитания 60–100px.
 */
export function keyboardAccessoryInset(_kbInset) {
  return 0;
}

/** Пока открыта шторка — держим высоту раскладки, не visualViewport. */
export function appFrameHeight({ overlayOpen, innerHeight, visualHeight, restHeight = 0 }) {
  const inner = Math.round(innerHeight || 0);
  const rest = Math.round(restHeight || 0);
  const vis = Math.round(visualHeight || inner || 0);
  if (overlayOpen) return Math.max(inner, rest);
  return vis;
}

/** Нижний зазор шторки: высота клавиатуры + 8–12px, без сжатия самой шторки. */
export function sheetBottomPad(kbInset, comfort = 10) {
  const kb = Math.max(0, Math.round(Number(kbInset) || 0));
  const gap = Math.max(8, Math.min(12, Math.round(Number(comfort) || 10)));
  return kb + gap;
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

/** На сколько сдвинуть scrollTop, чтобы поле с подписью было в видимой зоне с запасом. */
export function scrollDeltaToReveal({
  fieldTop,
  fieldBottom,
  scrollerTop,
  scrollerBottom,
  viewTop,
  viewBottom,
  padTop = 16,
  padBottom = 12,
}) {
  const top = Math.max(Number(scrollerTop) || 0, Number(viewTop) || 0) + padTop;
  const bottom = Math.min(Number(scrollerBottom) || 0, Number(viewBottom) || 0) - padBottom;
  const fTop = Number(fieldTop) || 0;
  const fBottom = Number(fieldBottom) || 0;
  if (bottom - top < 8) return Math.ceil(fTop - top);
  if (fBottom > bottom) return Math.ceil(fBottom - bottom);
  if (fTop < top) return -Math.ceil(top - fTop);
  return 0;
}
