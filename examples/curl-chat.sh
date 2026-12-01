#!/usr/bin/env bash
# Chat with the Cosmox Multi-LLM gateway from curl.
# The gateway must be running (npm run dev) and COSMOX_API_KEY must be
# set to the unified API key from the dashboard Keys page (it starts with
# "cosmox-"). Usage: COSMOX_API_KEY=cosmox-... ./curl-chat.sh "hello"
set -euo pipefail

if [ -z "${COSMOX_API_KEY:-}" ]; then
  echo "Set COSMOX_API_KEY to your unified API key first." >&2
  exit 1
fi

PROMPT="${1:-hi}"

curl http://localhost:3001/v1/chat/completions \
  -H "Authorization: Bearer $COSMOX_API_KEY" \
  -H "Content-Type: application/json" \
  -d "{
    \"model\": \"auto\",
    \"messages\": [{\"role\": \"user\", \"content\": \"$PROMPT\"}]
  }"
