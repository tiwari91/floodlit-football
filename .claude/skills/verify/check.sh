#!/bin/bash
# Run the build check, then the named suites, up to four at once (FF_JOBS changes that).
#   .claude/skills/verify/check.sh [suite ...]     default: the player movement suites
cd "$(dirname "$0")/../../.." || exit 1
[ $# -eq 0 ] && set -- move motion legsnap runmoves dropoff gaitlook
for s in "$@"; do [ -f "tests/$s.mjs" ] || { echo "no such suite: $s" >&2; exit 2; }; done
node tools/build.mjs --check || exit 1
logs=$(mktemp -d) || exit 1
i=0
for s in "$@"; do echo "$s $((i * 300))"; i=$((i + 1)); done |
	xargs -P "${FF_JOBS:-4}" -L 1 bash -c 'FF_PORT_SHIFT=$2 node "tests/$1.mjs" > "$0/$1.log" 2>&1; echo $? > "$0/$1.code"' "$logs"
bad=0
for s in "$@"; do
	code=$(cat "$logs/$s.code" 2>/dev/null || echo "none")
	grep -q '^FAIL' "$logs/$s.log" && [ "$code" = 0 ] && code="0, but with failures"
	echo "=== $s (exit $code)"; grep -E '^FAIL|^[0-9]+ passed' "$logs/$s.log" | cut -c1-400 || tail -15 "$logs/$s.log"
	[ "$code" = 0 ] || bad=$((bad + 1))
done
echo; [ $bad -eq 0 ] && echo "all $# suites passed" || echo "$bad of $# suites failed"
echo "every check with its numbers: $logs/<suite>.log"
[ $bad -eq 0 ]
