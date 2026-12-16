# Конвертация растровых ассетов в WebP

Все растровые ассеты книг переведены в WebP:

```text
PNG/JPG: 629 файлов, 208.5 MB
WebP:    626 новых файлов, 31.9 MB
```

Скрипт:

```bash
python3 scripts/convert-assets-webp.py --dry-run
python3 scripts/convert-assets-webp.py --quality 82 --delete-originals
```

Или:

```bash
npm run assets:webp
```

Параметры:

- `--quality 82` — степень сжатия WebP;
- `--delete-originals` — удалить исходные PNG/JPG после успешной конвертации;
- `--dry-run` — только показать список;
- `--workers 4` — число процессов.

Ссылки в `story.yaml`, `game.yaml`, плагинах и компонентах автоматически обновлены на `.webp`.
