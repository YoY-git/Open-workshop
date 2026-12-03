#!/bin/bash
# Cloud sessions only: the container starts on its own default Node, while this project uses the version in .nvmrc.
# Put that version first on PATH for the session's commands. Does nothing locally or if that Node is not installed.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ] || [ -z "${CLAUDE_ENV_FILE:-}" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}"
version="$(tr -d '[:space:]v' < .nvmrc)"
bin="/opt/node${version%%.*}/bin"
if [ -x "$bin/node" ]; then
  echo "export PATH=\"$bin:\$PATH\"" >> "$CLAUDE_ENV_FILE"
fi
