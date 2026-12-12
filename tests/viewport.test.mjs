import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

for (const path of ['../app.js', '../../../app.js']) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  function view() {
    const properties = new Map();
    const viewport = { width: 300, height: 600, scale: 1, offsetTop: 0 };
    class HTMLElement {
      isContentEditable = false;
      matches() { return true; }
    }
    const document = {
      activeElement: null,
      body: { clientHeight: 600 },
      documentElement: { style: {
        setProperty: (key, value) => properties.set(key, value),
        removeProperty: key => properties.delete(key),
      } },
    };
    const context = vm.createContext({ document, HTMLElement, window: { visualViewport: viewport }, ui: { shell: { getBoundingClientRect: () => ({width: 300}) } } });
    vm.runInContext(source.slice(source.indexOf('function updateViewport()'), source.indexOf('window.visualViewport?.addEventListener("resize", updateViewport)')), context);
    return { viewport, document, properties, update: context.updateViewport, focus: () => { document.activeElement = new HTMLElement(); } };
  }

  test(`${path}: full-width zoom-out fills the visible height at non-unit scales`, () => {
    const v = view();
    for (const scale of [0.8, 0.999, 1, 1.25]) {
      Object.assign(v.viewport, {height: 800, scale});
      v.update();
      assert.equal(v.properties.get('--app-height'), '800px');
    }
    v.viewport.height = 600;
    v.update();
    assert.equal(v.properties.has('--app-height'), false);
  });

  test(`${path}: a magnified view and stale smaller measurements retain CSS layout`, () => {
    const v = view();
    Object.assign(v.viewport, {width: 200, height: 800, scale: 1.5});
    v.update();
    assert.equal(v.properties.has('--app-height'), false);
    Object.assign(v.viewport, {width: 300, height: 450, scale: 1});
    v.update();
    assert.equal(v.properties.has('--app-height'), false);
  });

  test(`${path}: keyboard follows the full-width viewport regardless of reported scale`, () => {
    const v = view();
    v.focus();
    Object.assign(v.viewport, {height: 350, offsetTop: 20, scale: 0.95});
    v.update();
    assert.equal(v.properties.get('--app-height'), '350px');
    assert.equal(v.properties.get('--viewport-top'), '20px');
    v.document.activeElement = null;
    v.update();
    assert.equal(v.properties.has('--app-height'), false);
    assert.equal(v.properties.has('--viewport-top'), false);
  });

  test(`${path}: inactive viewport metrics cannot collapse the app`, () => {
    const v = view();
    v.focus();
    Object.assign(v.viewport, {width: 0, height: 0, scale: 0});
    v.update();
    assert.equal(v.properties.has('--app-height'), false);
  });
}
