---
name: quest-visual-qa
description: Capture desktop and mobile UI screenshots with Playwright, detect horizontal overflow and console errors, and produce a visual QA report. Use for menus, dialogues, tir, arena and other Quest UI changes.
---

# Visual QA

## Запуск

Нужен установленный Playwright и запущенный локальный сервер:

```bash
node .dsh/skills/quest-visual-qa/scripts/capture_visual_qa.mjs \
  --url http://127.0.0.1:3100 \
  --out visual-qa
```

Скрипт снимает desktop `1440x900` и mobile `390x844`, пишет `visual-qa.json` и PNG-файлы.

## Что проверять глазами

- горизонтальный overflow и обрезанные элементы;
- перекрытия панелей и логов;
- читаемость текста при 80–120% размера шрифта;
- мобильные размеры мишеней, прицела, кнопок;
- появление скрытых панелей и фаз анимации;
- консольные ошибки.

Для интерактивных сценариев (тир, арена, меню) открыть нужный экран вручную/через сохранение и повторить снимок. Скриншоты — артефакт проверки, не замена автотестам.
