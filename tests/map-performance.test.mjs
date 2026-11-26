import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import ts from 'typescript';

const root = existsSync(new URL('../src/', import.meta.url)) ? '../src/' : '../';
function load(path, dependencies = {}) {
  const content = readFileSync(new URL(root + path, import.meta.url), 'utf8');
  const code = ts.transpileModule(content, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const output = {};
  new Function('require', 'exports', code)(name => {
    assert.ok(name in dependencies, name); return dependencies[name];
  }, output);
  return output;
}
const live = load('features/map/live-event.ts');
const { reconcileMarkers, sameEvents, viewportQuery, createViewportLoader } = load('features/map/map-updates.ts', { './live-event': live });
const event = (id, extra = {}) => ({ id, latitude: -0.196, longitude: -78.483, status: 'planned', planned_count: 1, publication_count: 1, ...extra });

test('50 marcadores sin cambios conservan objetos, foco y selección sin reconstruir DOM', () => {
  const current = new Map(), calls = { create: 0, update: 0, remove: 0 };
  const operations = {
    create: e => { calls.create++; return { id: e.id, selected: false, focused: false }; },
    update: () => { calls.update++; }, remove: () => { calls.remove++; },
  };
  const events = Array.from({ length: 50 }, (_, i) => event(String(i)));
  reconcileMarkers(current, events, operations);
  const selected = current.get('2').marker; selected.selected = true; selected.focused = true;
  for (let i = 0; i < 20; i++) reconcileMarkers(current, events.map(e => ({ ...e })), operations);
  assert.deepEqual(calls, { create: 50, update: 0, remove: 0 });
  assert.equal(current.get('2').marker, selected);
  assert.equal(selected.selected && selected.focused, true);
});

test('solo se actualizan cambios visibles; altas, bajas y orden conservan los otros marcadores', () => {
  const current = new Map(), updates = [], removed = [];
  const operations = { create: e => ({ id: e.id }), update: (marker, e) => updates.push(e.id), remove: marker => removed.push(marker.id) };
  reconcileMarkers(current, [event('a'), event('b'), event('c')], operations);
  const marker = current.get('a').marker;
  reconcileMarkers(current, [event('c', { report_count: 2 }), event('a', { planned_count: 2 }), event('d')], operations);
  assert.deepEqual(updates, []); assert.deepEqual(removed, ['b']);
  assert.equal(current.get('a').marker, marker);
  reconcileMarkers(current, [event('a', { planned_count: 30, latitude: -0.2, title: 'Otro nombre' })], operations);
  assert.deepEqual(updates, ['a']); assert.equal(current.size, 1);
  assert.equal(current.get('a').event.title, 'Otro nombre');
});

test('los datos idénticos evitan otro render y los cambios de conteo, portada u orden se conservan', () => {
  const events = [event('a'), event('b')];
  assert.ok(sameEvents(events, events.map(e => ({ ...e }))));
  assert.ok(!sameEvents(events, [event('a', { planned_count: 2 }), event('b')]));
  assert.ok(!sameEvents(events, [event('a', { cover_url: '/new.jpg' }), event('b')]));
  assert.ok(!sameEvents(events, [...events].reverse()));
  assert.ok(!sameEvents(events, []));
});

test('la normalización de coordenadas incluye todo el borde visible y el área inicial de Quito', () => {
  const bounds = { getWest: () => -78.483178, getEast: () => -78.41, getSouth: () => -0.196211, getNorth: () => -0.1 };
  const params = new URLSearchParams(viewportQuery(bounds));
  assert.ok(Number(params.get('west')) <= bounds.getWest()); assert.ok(Number(params.get('east')) >= bounds.getEast());
  assert.ok(Number(params.get('south')) <= bounds.getSouth()); assert.ok(Number(params.get('north')) >= bounds.getNorth());
  assert.deepEqual(Object.fromEntries(new URLSearchParams(viewportQuery())), { west: '-78.65', south: '-0.45', east: '-78.3', north: '0.05' });
});

function harness() {
  const pending = [], commits = [], errors = [], loading = [];
  let clock = 0;
  const loader = createViewportLoader({
    request: (key, signal) => new Promise((resolve, reject) => pending.push({ key, signal, resolve, reject })),
    commit: data => commits.push(data), onError: value => errors.push(value), onLoading: value => loading.push(value), now: () => clock,
  });
  return { ...loader, pending, commits, errors, loading, advance: milliseconds => { clock += milliseconds; } };
}

test('una zona agrupa consultas simultáneas, omite duplicados recientes y permite refresco explícito', async () => {
  const h = harness(), first = h.load('quito');
  await h.load('quito'); assert.equal(h.pending.length, 1);
  h.pending[0].resolve([event('a')]); await first;
  await h.load('quito'); assert.equal(h.pending.length, 1);
  const forced = h.load('quito', true); assert.equal(h.pending.length, 2);
  h.pending[1].resolve([event('b')]); await forced;
  h.advance(5001); const fresh = h.load('quito'); assert.equal(h.pending.length, 3);
  h.pending[2].resolve([event('c')]); await fresh;
  assert.equal(h.commits.length, 3); assert.equal(h.loading.at(-1), false);
});

test('respuestas tardías no reemplazan la zona nueva aunque la red ignore la cancelación', async () => {
  const h = harness(), first = h.load('old'), second = h.load('new');
  assert.equal(h.pending[0].signal.aborted, true);
  h.pending[1].resolve('new events'); await second;
  h.pending[0].resolve('old events'); await first;
  assert.deepEqual(h.commits, ['new events']); assert.deepEqual(h.errors, [false]);
});

test('los fallos permiten reintentar la misma zona y se distinguen de una lista vacía', async () => {
  const h = harness(), first = h.load('quito');
  h.pending[0].reject(new Error('offline')); await first;
  assert.deepEqual(h.errors, [true]); assert.deepEqual(h.commits, []);
  const retry = h.load('quito'); assert.equal(h.pending.length, 2);
  h.pending[1].resolve([]); await retry;
  assert.deepEqual(h.commits, [[]]); assert.deepEqual(h.errors, [true, false]);
});

test('cerrar la página cancela el trabajo pendiente sin actualizar un componente desmontado', async () => {
  const h = harness(), pending = h.load('quito');
  const count = h.loading.length; h.dispose();
  assert.equal(h.pending[0].signal.aborted, true);
  h.pending[0].resolve('late'); await pending; await h.load('elsewhere');
  assert.equal(h.loading.length, count); assert.deepEqual(h.commits, []); assert.deepEqual(h.errors, []); assert.equal(h.pending.length, 1);
});

test('volver a la última zona reciente elimina el error de otra zona sin otra petición', async () => {
  const h = harness(), first = h.load('quito');
  h.pending[0].resolve('quito events'); await first;
  const other = h.load('other'); h.pending[1].reject(new Error('offline')); await other;
  assert.equal(h.errors.at(-1), true);
  await h.load('quito');
  assert.equal(h.pending.length, 2); assert.equal(h.errors.at(-1), false); assert.equal(h.loading.at(-1), false);
});
