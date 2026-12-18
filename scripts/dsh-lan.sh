#!/usr/bin/env bash
# Проброс DSH Web (localhost:3080) в локальную сеть на 192.168.1.50:3081.
# Работает, пока запущен этот скрипт. Для постоянного запуска добавьте его в автозагрузку.
set -euo pipefail
LAN_IP="${LAN_IP:-192.168.1.50}"
LISTEN_PORT="${LISTEN_PORT:-3081}"
TARGET_PORT="${TARGET_PORT:-3080}"
exec socat "TCP-LISTEN:${LISTEN_PORT},bind=${LAN_IP},reuseaddr,fork" "TCP:127.0.0.1:${TARGET_PORT}"
