#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

usage() {
  cat <<'EOF'
ListenBrainz Widget Operations Script

Usage:
  ./scripts/lb-widget.sh <command> [args]

Core commands:
  setup                         Install deps, create .env if missing, prepare data dir
  install                       Install npm dependencies
  dev                           Run development server
  start                         Run production server
  pull                          Git pull (fast-forward only)
  update                        Git pull + npm install
  health [url]                  Call health endpoint (default: http://localhost:3000/health)

Token commands (internal):
  token-generate <user> [note] [--unlimited] [--limit N] [--expires-days D]
  token-revoke <user> <token>
  token-list [user]
  token-rotate <user> <old_token_or_hash> [--note "text"] [--unlimited] [--limit N] [--expires-days D]
  signed-url <widget|api> <user> <token_or_hash> [ttl_sec] [query]

Docker helpers:
  docker-up                     docker compose up -d --build
  docker-down                   docker compose down
  docker-logs                   docker compose logs -f lb-widget

Convenience:
  widget-url <user> <token> [query]

Examples:
  ./scripts/lb-widget.sh setup
  ./scripts/lb-widget.sh token-generate YOUR_USERNAME "github-readme" --unlimited
  ./scripts/lb-widget.sh token-rotate YOUR_USERNAME OLD_TOKEN_OR_HASH --note "rotation"
  ./scripts/lb-widget.sh widget-url YOUR_USERNAME YOUR_TOKEN "theme=dark&layout=wide&palette=neon"
  ./scripts/lb-widget.sh signed-url widget YOUR_USERNAME YOUR_TOKEN 900 "theme=light&layout=compact&palette=minimal"
EOF
}

ensure_env() {
  if [[ ! -f .env ]]; then
    cp .env.example .env
    echo "Created .env from .env.example"
  fi
}

ensure_data_dir() {
  mkdir -p data
}

require_git_repo() {
  if [[ ! -d .git ]]; then
    echo "Not a git repository. Skipping git operation."
    exit 1
  fi
}

cmd="${1:-help}"
shift || true

case "$cmd" in
  setup)
    npm install
    ensure_env
    ensure_data_dir
    echo "Setup complete. Edit .env, then run token-generate and dev/start."
    ;;

  install)
    npm install
    ;;

  dev)
    npm run dev
    ;;

  start)
    npm start
    ;;

  pull)
    require_git_repo
    git pull --ff-only
    ;;

  update)
    require_git_repo
    git pull --ff-only
    npm install
    ;;

  health)
    url="${1:-http://localhost:3000/health}"
    curl -sS "$url"
    echo
    ;;

  token-generate)
    user="${1:-}"
    note="${2:-}"
    if [[ -z "$user" ]]; then
      echo "Usage: ./scripts/lb-widget.sh token-generate <user> [note] [--unlimited] [--limit N] [--expires-days D]"
      exit 1
    fi
    shift $(( $# >= 2 ? 2 : $# )) || true
    npm run token:generate -- --user "$user" --note "$note" "$@"
    ;;

  token-revoke)
    user="${1:-}"
    token="${2:-}"
    if [[ -z "$user" || -z "$token" ]]; then
      echo "Usage: ./scripts/lb-widget.sh token-revoke <user> <token>"
      exit 1
    fi
    npm run token:revoke -- --user "$user" --token "$token"
    ;;

  token-list)
    user="${1:-}"
    if [[ -n "$user" ]]; then
      npm run token:list -- --user "$user"
    else
      npm run token:list
    fi
    ;;

  token-rotate)
    user="${1:-}"
    old_token="${2:-}"
    if [[ -z "$user" || -z "$old_token" ]]; then
      echo "Usage: ./scripts/lb-widget.sh token-rotate <user> <old_token_or_hash> [--note \"text\"] [--unlimited] [--limit N] [--expires-days D]"
      exit 1
    fi
    shift 2 || true
    npm run token:rotate -- --user "$user" --old-token "$old_token" "$@"
    ;;

  signed-url)
    route="${1:-widget}"
    user="${2:-}"
    token="${3:-}"
    ttl="${4:-900}"
    query="${5:-theme=dark&layout=default&palette=classic}"
    if [[ -z "$user" || -z "$token" ]]; then
      echo "Usage: ./scripts/lb-widget.sh signed-url <widget|api> <user> <token_or_hash> [ttl_sec] [query]"
      exit 1
    fi
    npm run url:signed -- --route "$route" --user "$user" --token "$token" --ttl "$ttl" --query "$query"
    ;;

  docker-up)
    docker compose up -d --build
    ;;

  docker-down)
    docker compose down
    ;;

  docker-logs)
    docker compose logs -f lb-widget
    ;;

  widget-url)
    user="${1:-}"
    token="${2:-}"
    query="${3:-theme=dark&layout=default&palette=classic}"
    if [[ -z "$user" || -z "$token" ]]; then
      echo "Usage: ./scripts/lb-widget.sh widget-url <user> <token> [query]"
      exit 1
    fi
    echo "http://localhost:3000/widget/${user}/${token}?${query}"
    ;;

  help|-h|--help)
    usage
    ;;

  *)
    echo "Unknown command: $cmd"
    echo
    usage
    exit 1
    ;;
esac
