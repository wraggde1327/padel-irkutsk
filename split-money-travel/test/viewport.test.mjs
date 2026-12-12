import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  appFrameHeight,
  keyboardAccessoryInset,
  keyboardInset,
  scrollDeltaToReveal,
  shouldBlockOverscroll,
} from '../js/viewport.js';

describe('keyboardInset', () => {
  it('returns 0 without visualViewport', () => {
    assert.equal(keyboardInset(844, null), 0);
    assert.equal(keyboardInset(0, { height: 400 }), 0);
  });

  it('uses layout − offsetTop − height', () => {
    assert.equal(keyboardInset(844, { height: 500, offsetTop: 0 }), 344);
    assert.equal(keyboardInset(844, { height: 480, offsetTop: 44 }), 320);
  });

  it('uses restHeight when innerHeight shrinks with the keyboard', () => {
    assert.equal(keyboardInset(400, { height: 400, offsetTop: 0 }, 844), 444);
    assert.equal(keyboardInset(390, { height: 380, offsetTop: 0 }, 844), 464);
  });

  it('never goes negative', () => {
    assert.equal(keyboardInset(500, { height: 600, offsetTop: 0 }), 0);
  });
});

describe('keyboardAccessoryInset', () => {
  it('is 0 when the keyboard is closed', () => {
    assert.equal(keyboardAccessoryInset(0), 0);
    assert.equal(keyboardAccessoryInset(40), 0);
  });

  it('reserves space for Safari ^v✓ and suggestions when the keyboard is up', () => {
    assert.equal(keyboardAccessoryInset(80), 72);
    assert.equal(keyboardAccessoryInset(340), 72);
  });
});

describe('appFrameHeight', () => {
  it('keeps layout height while a sheet is open', () => {
    assert.equal(appFrameHeight({ overlayOpen: true, innerHeight: 844, visualHeight: 500 }), 844);
  });

  it('follows visual viewport when the page itself is focused', () => {
    assert.equal(appFrameHeight({ overlayOpen: false, innerHeight: 844, visualHeight: 500 }), 500);
  });
});

describe('shouldBlockOverscroll', () => {
  it('blocks when there is no inner scroller', () => {
    assert.equal(
      shouldBlockOverscroll({ hasScroller: false, scrollTop: 0, clientHeight: 100, scrollHeight: 100, goingDown: true }),
      true,
    );
  });

  it('blocks pull at the top and allows scrolling down', () => {
    const top = { hasScroller: true, scrollTop: 0, clientHeight: 100, scrollHeight: 400 };
    assert.equal(shouldBlockOverscroll({ ...top, goingDown: false }), true);
    assert.equal(shouldBlockOverscroll({ ...top, goingDown: true }), false);
  });

  it('blocks push at the bottom and allows scrolling up', () => {
    const bottom = { hasScroller: true, scrollTop: 300, clientHeight: 100, scrollHeight: 400 };
    assert.equal(shouldBlockOverscroll({ ...bottom, goingDown: true }), true);
    assert.equal(shouldBlockOverscroll({ ...bottom, goingDown: false }), false);
  });
});

describe('scrollDeltaToReveal', () => {
  it('scrolls down when the field sits below the visible bottom', () => {
    assert.equal(
      scrollDeltaToReveal({
        fieldTop: 350,
        fieldBottom: 420,
        scrollerTop: 80,
        scrollerBottom: 400,
        viewTop: 0,
        viewBottom: 400,
        padTop: 16,
        padBottom: 28,
      }),
      48,
    );
  });

  it('scrolls up when the field sits above the visible top', () => {
    assert.equal(
      scrollDeltaToReveal({
        fieldTop: 40,
        fieldBottom: 100,
        scrollerTop: 80,
        scrollerBottom: 400,
        viewTop: 0,
        viewBottom: 400,
        padTop: 16,
        padBottom: 28,
      }),
      -56,
    );
  });

  it('returns 0 when the field is already in view with padding', () => {
    assert.equal(
      scrollDeltaToReveal({
        fieldTop: 120,
        fieldBottom: 180,
        scrollerTop: 80,
        scrollerBottom: 400,
        viewTop: 0,
        viewBottom: 400,
        padTop: 16,
        padBottom: 28,
      }),
      0,
    );
  });
});
