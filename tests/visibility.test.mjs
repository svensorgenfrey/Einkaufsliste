import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

for (const path of ['../app.js', '../../../app.js']) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  function view() {
    const context = vm.createContext({
      state: { lists: [], activeId: 'one', ready: true, drag: null, query: '', hiddenItems: new Map() },
      render() {},
    });
    vm.runInContext(source.slice(source.indexOf('function activeList()'), source.indexOf('function clearSearch()')), context);
    const list = { id: 'one', items: [
      { id: 'a', kind: 'item', text: 'Äpfel', checked: true },
      { id: 'b', kind: 'item', text: 'Brot', checked: false },
      { id: 'h', kind: 'heading', text: 'Obst', checked: false },
      { id: 'd', kind: 'divider', text: '', checked: false },
    ] };
    context.state.lists.push(list);
    return { ...context, list, ids: () => Array.from(context.visibleItems(), item => item.id) };
  }

  test(`${path}: hiding captures checked items once and toggling restores everything`, () => {
    const v = view();
    assert.deepEqual(v.ids(), ['a', 'b', 'h', 'd']);
    v.toggleCheckedVisibility();
    assert.deepEqual(v.ids(), ['b', 'h', 'd']);
    // A storage refresh replaces objects but retains the captured IDs.
    v.list.items = v.list.items.map(item => ({ ...item, checked: item.kind === 'item' }));
    assert.deepEqual(v.ids(), ['b', 'h', 'd']);
    v.toggleCheckedVisibility();
    assert.deepEqual(v.ids(), ['a', 'b', 'h', 'd']);
    v.toggleCheckedVisibility();
    assert.deepEqual(v.ids(), ['h', 'd']);
  });

  test(`${path}: hiding covers the full list during search and stays local to each list`, () => {
    const v = view();
    v.state.query = 'Brot';
    v.toggleCheckedVisibility();
    assert.deepEqual(v.ids(), ['b']);
    v.state.query = '';
    assert.deepEqual(v.ids(), ['b', 'h', 'd']);
    v.state.lists.push({ id: 'two', items: [{ id: 'c', kind: 'item', text: 'Milch', checked: true }] });
    v.state.activeId = 'two';
    assert.deepEqual(v.ids(), ['c']);
    v.toggleCheckedVisibility();
    assert.deepEqual(v.ids(), []);
    v.state.activeId = 'one';
    assert.deepEqual(v.ids(), ['b', 'h', 'd']);
  });

  test(`${path}: toggling without checked items still captures a single moment`, () => {
    const v = view();
    v.list.items[0].checked = false;
    v.toggleCheckedVisibility();
    v.list.items[1].checked = true;
    assert.deepEqual(v.ids(), ['a', 'b', 'h', 'd']);
    assert.equal(v.state.hiddenItems.has('one'), true);
    v.toggleCheckedVisibility();
    assert.equal(v.state.hiddenItems.has('one'), false);
  });
}
