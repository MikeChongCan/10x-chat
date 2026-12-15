#!/usr/bin/env bash
# wait.sh <pageId> <provider-dir> [timeoutSec=600]
# MIN_COUNT=n: wait until read.ts .count >= n (set it to the count before send + 1).
set -euo pipefail
[[ ${MIN_COUNT:-0} =~ ^[0-9]+$ ]] || { echo 'MIN_COUNT must be a number' >&2; exit 2; }
[[ $# -ge 2 && $# -le 3 && $1 =~ ^(t[0-9]+|[0-9]+)$ && ${3:-600} =~ ^[1-9][0-9]*$ ]] || { echo 'Usage: wait.sh <pageId> <provider-dir> [timeoutSec=600]' >&2; exit 2; }
page=$1
provider=$2
seconds=${3:-600}
base=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
limit=$(command -v gtimeout || command -v timeout)
deadline=$((SECONDS + seconds))
last=''
stable=0
# A block (exit 3) or logout (exit 4) ends the wait once it shows on two polls with
# fewer than two clean polls between them. One poll can land mid-navigation (Grok moves
# from / to /c/<id> after send) and look signed out; a flapping page still ends the wait.
# The confirming poll comes 0.5 s later, and a state still pending at the deadline exits
# 3 or 4 instead of 124, so a real block is reported even with a short timeout.
bad_code=0
bad_state=''
bad_hits=0
clean=0
poll() {
  local remaining=$((deadline - SECONDS))
  ((remaining > 0)) || return 124
  local file="$provider/js/$1.ts"
  [[ -f $file ]] || file="$provider/js/$1.js"
  "$limit" "$remaining" "$base/js.sh" "$page" "$file"
}
# At the deadline, report a block or logout only if the last poll still showed it.
# A pending state from different classes in turn (block, logout, block) never confirms
# by class; it is reported here with the class of the last poll.
finish() {
  if ((bad_code && clean == 0)); then printf '%s\n' "$bad_state"; exit "$bad_code"; fi
  exit 124
}
while ((SECONDS < deadline)); do
  state=$(poll state) || { rc=$?; ((rc == 124)) && finish; exit "$rc"; }
  code=0
  if jq -e '.blocked != null' >/dev/null <<<"$state"; then
    code=3
  elif jq -e '.loggedIn == false' >/dev/null <<<"$state"; then
    code=4
  fi
  if ((code)); then
    if ((code == bad_code)); then bad_hits=$((bad_hits + 1)); else bad_code=$code bad_hits=1; fi
    bad_state=$state
    clean=0
    stable=0
    last=''
    if ((bad_hits >= 2)); then printf '%s\n' "$state"; exit "$code"; fi
    sleep 0.5
    continue
  fi
  clean=$((clean + 1))
  if ((clean >= 2)); then bad_code=0 bad_hits=0 bad_state=''; fi
  answer=$(poll read) || { rc=$?; ((rc == 124)) && finish; exit "$rc"; }
  # A result is its text plus media URLs, so image-only and video-only answers finish too.
  text=$(jq -r '[.text // "", (.images // [])[], (.videos // [])[]] | map(select(. != "")) | join("\n")' <<<"$answer")
  if jq -e --argjson min "${MIN_COUNT:-0}" '(.count // 0) < $min' >/dev/null <<<"$answer"; then
    text=''
  fi
  if jq -e '.generating == false' >/dev/null <<<"$state" && [[ -n $text && $text == "$last" ]]; then
    stable=$((stable + 1))
    if ((stable >= 2)); then printf '%s\n' "$answer"; exit 0; fi
  else
    stable=0
  fi
  last=$text
  remaining=$((deadline - SECONDS))
  ((remaining > 0)) || break
  if ((remaining < 3)); then sleep "$remaining"; else sleep 3; fi
done
finish
