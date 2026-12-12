import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { appFrameHeight, keyboardInset } from '../js/viewport.js';

describe('keyboardInset', () => {
  it('returns 0 without visualViewport', () => {
    assert.equal(keyboardInset(844, null), 0);
    assert.equal(keyboardInset(0, { height: 400 }), 0);
  });

  it('uses innerHeight − height − offsetTop', () => {
    assert.equal(keyboardInset(844, { height: 500, offsetTop: 0 }), 344);
    assert.equal(keyboardInset(844, { height: 480, offsetTop: 44 }), 320);
  });

  it('never goes negative', () => {
    assert.equal(keyboardInset(500, { height: 600, offsetTop: 0 }), 0);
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
