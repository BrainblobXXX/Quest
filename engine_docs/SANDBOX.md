# Sandbox-runtime

Статус: экспериментальный Worker-host. Это не OS-level sandbox и не замена
iframe/WASM-изоляции.

## 1. Где находится

```text
lib/sandbox/protocol.ts
lib/sandbox/workerHost.ts
lib/sandbox/driver.ts
lib/core/async-activity.ts
```

`AsyncActivityRuntime` принимает `AsyncActivityDriver`; для Worker есть
`SandboxWorkerDriver`.

Activity хранит `CoreSandboxConfig` (manifest, source, permissions), а эффекты
плагина применяются к `CoreState` через обычный `PluginResult`/`CoreEffect`.

## 2. Permissions

```ts
type SandboxPermission = 'network' | 'storage' | 'audio';
```

Разрешения проверяются host-слоем; это прототип capability-модели.

## 3. UI

Отдельных страниц `/dev/studio` и `/dev/sandbox` **нет**. Runtime оставлен как
библиотечный слой для будущих инструментов и не участвует в обычной игре.

## 4. Ограничения

- `Function`/`eval` внутри Worker доступны исполняемому коду;
- нет CSP-изоляции;
- нет лимитов CPU/памяти;
- нет подписи пакетов;
- нет UI для запуска произвольного исходника.

## 5. Подпись пакетов

`lib/core/plugin-package.ts` содержит прототип HMAC-SHA256 подписи и
`SignedPluginRegistry`. Для production нужна асимметричная подпись и доверенные
ключи.
