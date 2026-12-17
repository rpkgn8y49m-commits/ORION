#!/usr/bin/env bash
# Orion's own web search: installs SearXNG inside Ubuntu (WSL) on the mini PC, in ~/searxng. Run once, from Ubuntu:
#   bash /mnt/c/Users/<you>/ORION/windows/searxng-setup.sh
# Running it again updates SearXNG and keeps its settings. It listens only on this machine (127.0.0.1:8888).
set -euo pipefail
D="$HOME/searxng"
say() { printf '\n== %s\n' "$*"; }

say "Installing what SearXNG needs (Ubuntu may ask for the password you made for it)"
sudo apt-get update -qq
sudo apt-get install -y -qq python3-dev python3-babel python3-venv python-is-python3 git build-essential \
  libxslt-dev zlib1g-dev libffi-dev libssl-dev curl openssl >/dev/null

say "Getting SearXNG"
mkdir -p "$D"
if [ -d "$D/src/.git" ]; then git -C "$D/src" pull -q --ff-only; else git clone -q --depth 1 https://github.com/searxng/searxng "$D/src"; fi
[ -d "$D/pyenv" ] || python3 -m venv "$D/pyenv"
# shellcheck disable=SC1091
. "$D/pyenv/bin/activate"
pip install -q -U pip setuptools wheel pyyaml msgspec typing-extensions pybind11
(cd "$D/src" && pip install -q --use-pep517 --no-build-isolation -e .)

if [ ! -f "$D/settings.yml" ]; then
  say "Writing its settings (JSON answers on, only on this machine)"
  KEY=$(openssl rand -hex 32)
  cat > "$D/settings.yml" <<EOF
use_default_settings: true
general:
  instance_name: "Orion search"
server:
  secret_key: "$KEY"
  bind_address: "127.0.0.1"
  port: 8888
  limiter: false
  image_proxy: false
search:
  safe_search: 0
  formats:
    - html
    - json
EOF
fi

cat > "$D/run.sh" <<'EOF'
#!/usr/bin/env bash
# Orion's web search, started hidden by the Orion shortcut (windows/start-orion.ps1).
cd "$HOME/searxng/src"
. "$HOME/searxng/pyenv/bin/activate"
export SEARXNG_SETTINGS_PATH="$HOME/searxng/settings.yml"
exec python -m searx.webapp
EOF
chmod +x "$D/run.sh"

say "Trying a search"
"$D/run.sh" > "$D/test.log" 2>&1 &
P=$!
OK=""
for _ in $(seq 1 40); do
  sleep 1
  R=$(curl -s "http://127.0.0.1:8888/search?q=bbc+news&format=json" || true)
  if printf '%s' "$R" | grep -q '"results"'; then OK=1; break; fi
done
kill "$P" 2>/dev/null || true
if [ -n "$OK" ]; then
  N=$(printf '%s' "$R" | grep -o '"url"' | wc -l || true)
  echo "DONE: SearXNG works ($N results for a test search)."
else
  echo "It didn't answer. The last lines of its log:"; tail -25 "$D/test.log"
fi
