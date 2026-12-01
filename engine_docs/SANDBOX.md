# Sandbox для сторонних плагинов

Статус: экспериментальный Worker-host. Это не OS-level sandbox и не замена
полноценной изоляции iframe/WASM.

## Что сделано

- плагин исполняется в Web Worker вне main thread;
- у Worker нет DOM и React;
- исходник плагина передаётся в Worker и исполняется там;
- host проверяет заявленные permissions;
- по умолчанию отключены `fetch`, `XMLHttpRequest`, `WebSocket`,
  `importScripts`, `indexedDB` и `caches`;
- события и ViewModel передаются через postMessage-RPC;
- результат возвращается в виде `SandboxResult`.

## Permissions

```ts
type SandboxPermission = 'network' | 'storage' | 'audio';
```

Host разрешает только те permissions, которые включены в UI/конфигурации.
Плагин, запрашивающий запрещённое разрешение, не запускается.

## Ограничения

- Worker разделяет origin с приложением; это не абсолютная изоляция;
- `Function`/`eval` внутри Worker всё ещё доступны исполняемому коду;
- нет CSP-изоляции и ресурсных лимитов CPU/памяти;
- нет подписи пакетов;
- sandbox-плагин может быть activity через `CoreSandboxConfig` и
  `AsyncActivityRuntime`; демо доступно в `/dev/studio`;
- отдельная страница `/dev/sandbox` по-прежнему позволяет запускать
  произвольный исходник и смотреть RPC.

## Async Activity

`AsyncActivityRuntime` принимает `AsyncActivityDriver`; для Worker есть
`SandboxWorkerDriver`. Activity хранит `CoreSandboxConfig` с исходником,
manifest и permissions, а эффекты плагина применяются к `CoreState` через
обычный `WorldEffect`.

## Подпись и реестр

`lib/core/plugin-package.ts`:

- HMAC-SHA256 подпись пакета;
- `verifyPluginPackage`;
- `SignedPluginRegistry` с версиями.

Это прототип целостности. Для production нужна асимметричная подпись,
доверенные ключи и проверка перед загрузкой.

## Следующий шаг

- добавить iframe/WASM-режим;
- ограничить CPU/память;
- заменить HMAC на Ed25519;
- добавить marketplace.
