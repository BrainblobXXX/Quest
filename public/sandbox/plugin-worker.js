/* Sandboxed third-party plugin runner.
 * Runs outside the main thread. Network/storage APIs are disabled unless
 * the host grants the corresponding permission.
 */
'use strict';

let plugin = null;
let state = null;
let context = null;

function deny(name) {
  try {
    self[name] = () => { throw new Error(`SANDBOX_DENIED:${name}`); };
  } catch {
    // некоторые API нельзя переопределить — это не должно ломать запуск
  }
}

function applyPermissions(granted) {
  const permissions = new Set(granted || []);
  if (!permissions.has('network')) {
    deny('fetch');
    deny('XMLHttpRequest');
    deny('WebSocket');
    deny('EventSource');
    deny('importScripts');
  }
  if (!permissions.has('storage')) {
    deny('indexedDB');
    deny('caches');
  }
  if (!permissions.has('audio')) {
    self.Audio = undefined;
  }
}

function describe(error) {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

self.onmessage = (message) => {
  const request = message.data;
  try {
    if (request.type === 'init') {
      const payload = request.payload;
      applyPermissions(payload.granted);
      const module = { exports: {} };
      // В Worker нет DOM; исходник исполняется отдельно от React-приложения.
      // Это не заменяет OS-изоляцию, но убирает доступ к основному окну.
      Function('module', 'exports', payload.source)(module, module.exports);
      plugin = module.exports.default || module.exports;
      if (!plugin || typeof plugin.reduce !== 'function') {
        throw new Error('SANDBOX_PLUGIN_INVALID: reduce is required');
      }
      // Манифест — данные, а не доверенный код хоста.
      const manifest = payload.manifest || plugin.manifest || {};
      if (!manifest.id) throw new Error('SANDBOX_MANIFEST: id is required');
      context = {
        rng: () => Math.random(),
        now: () => 0,
        counters: payload.context?.counters || {},
        items: payload.context?.items || {},
        getAssetUrl: (path) => path,
      };
      state = payload.state !== undefined
        ? payload.state
        : typeof plugin.createState === 'function'
          ? plugin.createState(payload.config || {}, context)
          : {};
      self.postMessage({
        id: request.id,
        type: 'ready',
        state,
        view: typeof plugin.view === 'function' ? plugin.view(state) : undefined,
      });
      return;
    }

    if (request.type === 'event') {
      if (!plugin) throw new Error('SANDBOX_NOT_READY');
      const result = plugin.reduce(state, request.payload, context);
      state = result.state;
      self.postMessage({
        id: request.id,
        type: 'result',
        result: {
          state: result.state,
          effects: result.effects || [],
          status: result.status || 'active',
          outcome: result.outcome,
          view: typeof plugin.view === 'function' ? plugin.view(state) : undefined,
        },
      });
      return;
    }

    if (request.type === 'view') {
      self.postMessage({
        id: request.id,
        type: 'view',
        view: plugin && typeof plugin.view === 'function' ? plugin.view(state) : undefined,
      });
      return;
    }

    if (request.type === 'dispose') {
      self.close();
    }
  } catch (error) {
    self.postMessage({ id: request.id, type: 'error', error: describe(error) });
  }
};
