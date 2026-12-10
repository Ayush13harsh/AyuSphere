#!/usr/bin/env bash
# Run with a logged-in Vercel CLI. No dotenv files are sourced by this helper.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
site_url="https://ayu-sphere-jade.vercel.app"
usage() {
    cat <<'USAGE'
Usage: scripts/vercel_manage.sh COMMAND
  status [deployment-url-or-id]       Inspect deployment (defaults to the live site)
  deploy                             Deploy the current checkout to the linked production project
  logs [deployment-url-or-id]         Read build logs for a deployment
  runtime-logs [deployment-url-or-id] Read recent runtime logs
  env KEY [production|preview|development] < value-file

Install the official Vercel CLI and log in. For deploy/env, run 'vercel link' at
the repository root and select the existing AyuSphere project (or configure
VERCEL_ORG_ID and VERCEL_PROJECT_ID in CI). Environments default to production.
Environment values are read from stdin. NEXT_PUBLIC_ values are public config;
other keys are stored as secrets. Redeploy to apply environment changes.
USAGE
}

case "${1:-}" in
    ''|-h|--help|help) usage; exit 0 ;;
    status|logs|runtime-logs) [[ $# -le 2 && ${2:-default} != -* ]] || { usage >&2; exit 2; } ;;
    deploy) [[ $# -eq 1 ]] || { usage >&2; exit 2; } ;;
    env)
        [[ $# -ge 2 && $# -le 3 && $2 =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || { usage >&2; exit 2; }
        case "${3:-production}" in production|preview|development) ;; *) usage >&2; exit 2 ;; esac
        [[ ! -t 0 ]] || { echo 'Pipe the secret or redirect a protected file into stdin.' >&2; exit 2; }
        ;;
    *) usage >&2; exit 2 ;;
esac

command -v vercel >/dev/null || { echo 'Install the official Vercel CLI first: https://vercel.com/docs/cli' >&2; exit 1; }
cd "$repo_root"
case "$1" in
    deploy|env)
        if [[ ! -f .vercel/project.json && ( -z ${VERCEL_ORG_ID:-} || -z ${VERCEL_PROJECT_ID:-} ) ]]; then
            echo 'Link the existing AyuSphere project from the repository root with vercel link.' >&2
            exit 1
        fi ;;
esac
case "$1" in
    status) exec vercel inspect "${2:-$site_url}" ;;
    deploy) exec vercel deploy --prod ;;
    logs) exec vercel inspect "${2:-$site_url}" --logs ;;
    runtime-logs) exec vercel logs --deployment "${2:-$site_url}" ;;
    env)
        visibility=--sensitive
        if [[ $2 == NEXT_PUBLIC_* ]]; then visibility=--no-sensitive; fi
        exec vercel env add "$2" --environment "${3:-production}" "$visibility" --force --yes
        ;;
esac
