import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

for (const path of ['../app.js', '../../../app.js']) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  function view() {
    const properties = new Map();
    const viewport = { width: 300, height: 600, scale: 1, offsetTop: 0 };
    const context = vm.createContext({ window: { visualViewport: viewport }, document: { documentElement: { style: {
      setProperty: (key, value) => properties.set(key, value),
      removeProperty: key => properties.delete(key),
    } } } });
    vm.runInContext(source.slice(source.indexOf('function updateViewport()'), source.indexOf('window.visualViewport?.addEventListener("resize", updateViewport)')), context);
    return { viewport, properties, update: context.updateViewport, window: context.window };
  }

  test(`${path}: full-width zoom-out fills the visible height at non-unit scales`, () => {
    const v = view();
    for (const scale of [0.8, 0.999, 1, 1.25]) {
      Object.assign(v.viewport, {height: 800, scale});
      v.update();
      assert.equal(v.properties.get('--app-height'), '800px');
    }
  });

  test(`${path}: bottom toolbar expansion and collapse move the footer in both directions`, () => {
    const v = view();
    for (const height of [600, 450, 600, 800, 450]) {
      v.viewport.height = height;
      v.update();
      assert.equal(v.properties.get('--app-height'), `${height}px`);
    }
  });

  test(`${path}: magnification and viewport panning keep the footer at the visible bottom`, () => {
    const v = view();
    Object.assign(v.viewport, {width: 200, height: 350, scale: 1.5, offsetTop: 75});
    v.update();
    assert.equal(v.properties.get('--app-height'), '350px');
    assert.equal(v.properties.get('--viewport-top'), '75px');
  });

  test(`${path}: keyboard dismissal restores visible height without requiring focus changes`, () => {
    const v = view();
    for (const height of [350, 600]) {
      Object.assign(v.viewport, {height, scale: 0.95});
      v.update();
      assert.equal(v.properties.get('--app-height'), `${height}px`);
    }
  });

  test(`${path}: inactive or unavailable viewport metrics fall back to CSS`, () => {
    const v = view();
    v.update();
    Object.assign(v.viewport, {width: 0, height: 0, scale: 0});
    v.update();
    assert.equal(v.properties.has('--app-height'), false);
    assert.equal(v.properties.has('--viewport-top'), false);
    v.window.visualViewport = undefined;
    v.update();
    assert.equal(v.properties.has('--app-height'), false);
  });
}
