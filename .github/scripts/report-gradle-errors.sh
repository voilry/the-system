#!/usr/bin/env bash
#
# Pull the compiler errors out of a Gradle log.
#
# GitHub hides the raw job log and the artifacts behind a sign-in, so a failed
# Kotlin compile was unreadable from outside. The excerpt this script prints
# is copied into two places that are public: the job annotations and the job
# summary. Both are visible on a public repository without an account.
#
# Usage: report-gradle-errors.sh <log-file> [max-lines]

set -uo pipefail

log="${1:-}"
max="${2:-60}"

if [ -z "$log" ] || [ ! -f "$log" ]; then
  echo "No log file at '${log}'."
  exit 0
fi

# The Kotlin compiler prints "e: file:line:column: message". Gradle prints
# "error:" and "FAILURE:". Everything else is noise around the real cause.
grep -E "^e: |error:|FAILURE:|What went wrong|^Caused by:|\* What went wrong|\* Try:" "$log" \
  | head -n "$max" || true
