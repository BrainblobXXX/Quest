#!/usr/bin/env bash
# LAN-тоннель к игровому серверу: 192.168.1.50:3082 -> 127.0.0.1:3100.
# Прямой адрес http://192.168.1.50:3100/ тоже доступен, если сервер запущен.
set -euo pipefail
LAN_IP="${LAN_IP:-192.168.1.50}"
LISTEN_PORT="${LISTEN_PORT:-3082}"
TARGET_PORT="${TARGET_PORT:-3100}"
exec socat "TCP-LISTEN:${LISTEN_PORT},bind=${LAN_IP},reuseaddr,fork" "TCP:127.0.0.1:${TARGET_PORT}"
