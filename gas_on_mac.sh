#!/bin/sh
# Gas prices from this Mac: the backup for Brad's server (timer/gas_prices.py), which reads them at 9:00 and noon.
# launchd runs this at 9:30 (mac/com.kannapolistalk.gas.plist); it stops if today's prices are already in. Otherwise it
# reads them in its own worktree of origin/main (so work in progress here is never touched) and pushes
# data/generated/gas.json only when both lists are fresh. To be removed if the server does well through Dec 10, 2026.
set -eu
ROOT="$(cd "$(dirname "$0")" && pwd)"
WT="$ROOT/.scratch/gas-worktree"
PY=/usr/local/bin/python3 # has py-gasbuddy 0.7.2 (pip install py-gasbuddy==0.7.2; Python 3.13+)
export PATH="/usr/local/bin:/usr/bin:/bin"
echo "== $(date '+%Y-%m-%d %H:%M')"

cd "$ROOT"
# Just after the Mac wakes, the network may not be up yet (Dec 1, 2026: "ssh: connect to host github.com port 22"):
# try for up to 15 minutes before giving up.
for i in $(seq 1 30); do
  git fetch -q origin main 2>/dev/null && break
  [ "$i" = 30 ] && { echo "GitHub unreachable for 15 minutes; giving up."; exit 1; }
  sleep 30
done
[ -d "$WT" ] || git worktree add -q --detach "$WT" origin/main
cd "$WT"
git checkout -q --detach origin/main
git reset -q --hard origin/main
[ -e .env ] || ln -s "$ROOT/.env" .env # KDASH_CONTACT for the request headers

if "$PY" etl/accept_gas.py --have-today; then echo "Today's prices are already in."; exit 0; fi
"$PY" etl/run_all.py gas

if git diff --quiet -- data/generated/gas.json; then echo "No gas changes."; exit 0; fi
if ! "$PY" -c 'import json,sys; g=json.load(open("data/generated/gas.json"))["grades"]; sys.exit(any(v.get("stale") for v in g.values()))'; then
  echo "GasBuddy refused this Mac too; not pushing a kept list."; git checkout -q -- data/generated/gas.json; exit 1
fi
git add data/generated/gas.json
git -c user.name="kdash-bot" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
  commit -q -m "Refresh gas prices ($(date +%Y-%m-%d), from Brad's Mac)"
for i in 1 2 3; do
  git push -q origin HEAD:main && { echo "Pushed."; exit 0; }
  sleep 10; git fetch -q origin main; git rebase -q origin/main
done
echo "Push failed."; exit 1
