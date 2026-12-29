#!/usr/bin/env bash
# Standalone, optional curl runner for the same A01-A10 cases. Run it separately.
set -euo pipefail
for dependency in curl jq; do
  command -v "$dependency" >/dev/null || { echo "Install $dependency first." >&2; exit 2; }
done
base=https://jsonplaceholder.typicode.com
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
trap 'echo "Failed at $id" >&2' ERR
body="$tmp/body"
headers="$tmp/headers"
id=setup

call() {
  local method=$1 path=$2 expected=$3 status
  local -a data=()
  if [[ $# == 4 ]]; then data=(-H 'Content-Type: application/json' --data "$4"); fi
  sleep 1
  status=$(curl -sS --max-time 20 -X "$method" -H 'Accept: application/json' \
    -D "$headers" -o "$body" -w '%{http_code}' "${data[@]}" "$base$path")
  [[ $status == "$expected" ]] || { echo "$method $path returned $status. Expected $expected." >&2; return 1; }
  grep -qi '^content-type: application/json' "$headers"
}
check() { jq -e "$@" "$body" >/dev/null; }
passed() { echo "$id PASS"; }
header() { awk -v name="$1:" 'tolower($1)==name {gsub(/\r/,"",$2);print $2}' "$headers"; }

id=A01
call GET /posts/1 200
check 'keys==["body","id","title","userId"] and .id==1 and .userId==1 and
       ([.title,.body] | all(type=="string" and test("\\S")))'
passed

id=A02
call GET '/posts?userId=2' 200
check 'length==10 and all(.userId==2) and (map(.id)|unique|length==10)'
passed

id=A03
call GET '/posts?_page=1&_limit=5' 200
check 'map(.id)==[1,2,3,4,5]'
[[ $(header x-total-count) == 100 ]]
grep -Ei '^link:.*_page=2[^>]*>; *rel="next"' "$headers" >/dev/null
call GET '/posts?_page=2&_limit=5' 200
check 'map(.id)==[6,7,8,9,10]'
[[ $(header x-total-count) == 100 ]]
passed

id=A04
call GET /posts/999999 404
check '.=={}'
passed

id=A05
call GET '/posts?userId=999999' 200
check '.==[]'
passed

id=A06
draft='{"title":"Playwright QA","body":"Synthetic test","userId":1}'
call POST /posts 201 "$draft"
check --argjson d "$draft" '.==($d+{id:101})'
passed

id=A07
replacement='{"id":1,"title":"Revised title","body":"Replacement text","userId":2}'
call PUT /posts/1 200 "$replacement"
check --argjson d "$replacement" '.==$d'
passed

id=A08
call GET /posts/1 200
cp "$body" "$tmp/original"
call PATCH /posts/1 200 '{"title":"QA patch only"}'
check --slurpfile old "$tmp/original" '.==($old[0]+{title:"QA patch only"})'
passed

id=A09
call DELETE /posts/1 200
check '.=={}'
call GET /posts/1 200
check '.id==1 and .userId==1'
passed

id=A10
call GET /posts/1 200
limit=$(header x-ratelimit-limit)
remaining=$(header x-ratelimit-remaining)
reset=$(header x-ratelimit-reset)
[[ $limit =~ ^[0-9]+$ && $remaining =~ ^[0-9]+$ && $reset =~ ^[0-9]+$ ]]
((limit>0 && remaining<=limit && reset>0))
passed
