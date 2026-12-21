#!/usr/bin/env bash
# Panggil API Dokploy: dokploy.sh <deploy|stop> <applicationId>
# Butuh env DOKPLOY_URL (mis. https://dokploy.example.com) dan DOKPLOY_API_KEY.
# applicationId kosong = secret belum diisi → dilewati dengan warning (bukan gagal).
set -euo pipefail

action="${1:?aksi wajib: deploy|stop}"
app_id="${2:-}"

case "$action" in
  deploy|stop) ;;
  *) echo "::error::Aksi tidak dikenal: $action"; exit 1 ;;
esac

if [ -z "$app_id" ]; then
  echo "::warning::Application ID Dokploy belum diisi di repository secrets, '$action' dilewati."
  exit 0
fi

if [ -z "${DOKPLOY_URL:-}" ] || [ -z "${DOKPLOY_API_KEY:-}" ]; then
  echo "::error::Secret DOKPLOY_URL / DOKPLOY_API_KEY belum diisi."
  exit 1
fi

curl --fail-with-body -sS -X POST "${DOKPLOY_URL%/}/api/application.${action}" \
  -H "x-api-key: ${DOKPLOY_API_KEY}" \
  -H "Content-Type: application/json" \
  -d "{\"applicationId\":\"${app_id}\"}"
echo
echo "✅ Dokploy application.${action} terkirim."
