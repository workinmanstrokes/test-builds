#!/bin/sh
# ---------------------------------------------------------------
# rea-setup-alpine.sh
# Sets up REA (Reverse Engineer Anything) in Acode's Alpine Linux
# terminal on an Android phone (arm64). Plain POSIX sh, so it runs
# in Alpine's default shell (busybox ash).
#
# How to run (in Acode's terminal):
#   sh ~/rea-setup-alpine.sh
#
# What it does, in order (safe to run again; it skips what's done):
#   1. Installs Alpine packages REA needs: nodejs, npm, git, bash,
#      curl, procps-ng (a full "ps", which REA requires on Linux).
#   2. Checks Node.js against REA's rule:
#      ^22.23.4 || ^24.22.1 || >=26.12.1
#      If too old, tries Alpine's nodejs-current, then (only if you
#      say yes) Alpine's edge repository.
#   3. Looks for Claude Code ("claude"). If it's missing, asks you
#      before installing it with npm (@anthropic-ai/claude-code),
#      then checks that it really starts on this phone.
#   4. Runs REA's own setup ("npx rea-agents setup") from a neutral
#      folder (~/rea-work). REA shows its plan and YOU approve it.
#   5. Runs REA's doctor and prints a pass/fail summary.
#   6. Makes a tiny sample app, has REA analyze it as a real test,
#      and prints the command so you can try it yourself.
#
# It does NOT install Ghidra or Java. They're too heavy for a phone,
# and Ghidra's native decompiler has no musl arm64 build.
#
# Options:
#   --plan-only    Show REA's setup plan without changing anything
#                  in your agent config (REA setup --dry-run).
#   --doctor-only  Only run REA's readiness check.
#   --no-claude    Don't look for or offer Claude Code.
#   --help         Show this help.
#
# Get REA only from github.com/morluto/rea, rea.tools or the
# rea-agents npm package. This script uses the npm package.
# ---------------------------------------------------------------

REA_PKG="rea-agents@latest"
WORK_DIR="${HOME:-/root}/rea-work"
SAMPLE_DIR="$WORK_DIR/sample-app"

PLAN_ONLY=0
DOCTOR_ONLY=0
NO_CLAUDE=0

for arg in "$@"; do
  case "$arg" in
    --plan-only) PLAN_ONLY=1 ;;
    --doctor-only) DOCTOR_ONLY=1 ;;
    --no-claude) NO_CLAUDE=1 ;;
    -h|--help)
      sed -n '2,40p' "$0" | sed 's/^# \{0,1\}//'
      exit 0 ;;
    *) echo "Unknown option: $arg (try --help)"; exit 2 ;;
  esac
done

# ---------- output helpers (short lines for a phone) ----------
if [ -t 1 ]; then
  C_B=$(printf '\033[1;36m'); C_G=$(printf '\033[32m')
  C_Y=$(printf '\033[33m'); C_R=$(printf '\033[31m')
  C_0=$(printf '\033[0m')
else
  C_B=""; C_G=""; C_Y=""; C_R=""; C_0=""
fi
step() { printf '\n%s== %s%s\n' "$C_B" "$1" "$C_0"; }
ok()   { printf '%s[OK]%s %s\n' "$C_G" "$C_0" "$1"; }
warn() { printf '%s[!!]%s %s\n' "$C_Y" "$C_0" "$1"; }
bad()  { printf '%s[NO]%s %s\n' "$C_R" "$C_0" "$1"; }
say()  { printf '     %s\n' "$1"; }

# Summary lines collected as we go, printed at the end.
SUMMARY=""
note() { SUMMARY="$SUMMARY
$1"; }

# Ask a yes/no question. Reads from the terminal even if the script
# itself was piped in. Default is No.
ask() {
  printf '%s%s [y/N] %s' "$C_Y" "$1" "$C_0"
  ans=""
  if [ -r /dev/tty ]; then read -r ans </dev/tty; else read -r ans; fi
  case "$ans" in y|Y|yes|YES|Yes) return 0 ;; *) return 1 ;; esac
}

# Run a command with a time limit when busybox/coreutils timeout exists.
with_timeout() {
  secs="$1"; shift
  if command -v timeout >/dev/null 2>&1; then
    timeout "$secs" "$@"
  else
    "$@"
  fi
}

# ---------- Node.js version rule ----------
# REA's package.json: "node": "^22.23.4 || ^24.22.1 || >=26.12.1"
node_version() { node -v 2>/dev/null | sed 's/^v//'; }

node_ok() {
  v="$1"
  [ -n "$v" ] || return 1
  maj=$(echo "$v" | cut -d. -f1)
  min=$(echo "$v" | cut -d. -f2)
  pat=$(echo "$v" | cut -d. -f3 | sed 's/[^0-9].*//')
  case "$maj$min$pat" in *[!0-9]*|"") return 1 ;; esac
  case "$maj" in
    22) [ "$min" -gt 23 ] || { [ "$min" -eq 23 ] && [ "$pat" -ge 4 ]; } ;;
    24) [ "$min" -gt 22 ] || { [ "$min" -eq 22 ] && [ "$pat" -ge 1 ]; } ;;
    26) [ "$min" -gt 12 ] || { [ "$min" -eq 12 ] && [ "$pat" -ge 1 ]; } ;;
    *)  [ "$maj" -ge 27 ] ;;
  esac
}

# ---------- 0. where are we? ----------
step "Checking this terminal"
if [ ! -f /etc/alpine-release ]; then
  bad "This isn't Alpine Linux."
  say "Run it in Acode's terminal."
  exit 1
fi
ALPINE_VER=$(cat /etc/alpine-release)
ARCH=$(uname -m)
ok "Alpine $ALPINE_VER on $ARCH"
if [ "$(id -u)" != "0" ]; then
  bad "Needs root to install packages."
  say "Acode's terminal is root by"
  say "default; run it there."
  exit 1
fi

# ---------- 1. Alpine packages ----------
install_packages() {
  step "Step 1 of 6: Alpine packages"
  say "Will install: nodejs npm git"
  say "bash curl procps-ng"
  say "(apk, Alpine's own installer)"
  if ! ask "Go ahead?"; then
    bad "Stopped. Nothing installed."
    exit 1
  fi
  say "Refreshing package lists..."
  if ! apk update >/dev/null 2>&1; then
    bad "apk update failed."
    say "Check your internet, then"
    say "run this script again."
    exit 1
  fi
  # REA needs a procps-compatible ps; busybox's ps isn't enough.
  if apk add nodejs npm git bash curl procps-ng ca-certificates; then
    ok "Packages installed"
  else
    bad "Some packages failed."
    say "Try: apk update && apk upgrade"
    say "then run this script again."
    exit 1
  fi
  # REA runs /bin/ps with these exact options before it starts any
  # helper process. Busybox's ps rejects them; procps-ng's accepts.
  if /bin/ps -axo pid=,ppid=,pgid=,uid=,stat=,command= \
       >/dev/null 2>&1; then
    ok "Full ps (procps-ng) works"
  else
    warn "/bin/ps is still busybox's."
    say "JavaScript analysis will fail."
    say "Try: apk fix procps-ng"
    note "ps check: FAIL"
  fi
}

# ---------- 2. Node.js version ----------
edge_mirror() {
  # Reuse the mirror your system already uses.
  m=$(grep -E '^https?://' /etc/apk/repositories 2>/dev/null \
      | head -n 1 | sed -E 's#/(v[0-9.]+|edge|latest-stable)/.*##')
  [ -n "$m" ] || m="https://dl-cdn.alpinelinux.org/alpine"
  echo "$m"
}

fix_node() {
  step "Step 2 of 6: Node.js version"
  v=$(node_version)
  if node_ok "$v"; then
    ok "Node.js $v is fine for REA"
    return 0
  fi
  warn "Node.js ${v:-missing} is too old."
  say "REA needs 22.23.4+, 24.22.1+"
  say "or 26.12.1+."

  # Try 1: newest nodejs in this Alpine release.
  say "Trying an update of nodejs..."
  apk add --upgrade nodejs npm >/dev/null 2>&1
  v=$(node_version)
  if node_ok "$v"; then ok "Node.js $v"; return 0; fi

  # Try 2: nodejs-current (community repo, same release).
  say "Trying nodejs-current..."
  if ! apk add nodejs-current npm >/dev/null 2>&1; then
    apk del nodejs npm >/dev/null 2>&1
    apk add nodejs-current npm >/dev/null 2>&1
  fi
  v=$(node_version)
  if node_ok "$v"; then ok "Node.js $v"; return 0; fi

  # Try 3: Alpine edge (rolling). Ask first.
  warn "Alpine $ALPINE_VER has no new"
  say "enough Node.js. Alpine 'edge'"
  say "(its rolling repo) has one."
  say "This adds edge as a tagged repo"
  say "and takes only Node.js from it."
  say "It may also update some system"
  say "libraries (like musl) to edge."
  if ask "Use Alpine edge for Node.js?"; then
    mirror=$(edge_mirror)
    grep -q '^@edge ' /etc/apk/repositories ||
      echo "@edge $mirror/edge/main" >> /etc/apk/repositories
    grep -q '^@edgecommunity ' /etc/apk/repositories ||
      echo "@edgecommunity $mirror/edge/community" \
        >> /etc/apk/repositories
    apk update >/dev/null 2>&1
    apk del nodejs-current >/dev/null 2>&1
    apk add nodejs@edge npm@edgecommunity ||
      apk add nodejs@edge npm@edge
    v=$(node_version)
    if node_ok "$v"; then ok "Node.js $v (edge)"; return 0; fi
  fi
  bad "No suitable Node.js."
  say "Updating Acode's terminal to a"
  say "newer Alpine (reinstall it in"
  say "Terminal Settings) also fixes it."
  note "Node.js: FAIL (${v:-missing})"
  exit 1
}

# ---------- 3. Claude Code ----------
CLAUDE_OK=0
claude_runs() {
  out=$(with_timeout 60 claude --version 2>&1) || return 1
  echo "$out" | grep -qi 'claude' || return 1
  CLAUDE_VER=$(echo "$out" | head -n 1)
  return 0
}

npm_bin_on_path() {
  # npm's global bin may not be on PATH in Acode's shell.
  gbin="$(npm prefix -g 2>/dev/null)/bin"
  if [ -x "$gbin/claude" ] && ! command -v claude >/dev/null 2>&1
  then
    PATH="$gbin:$PATH"; export PATH
    warn "claude is in $gbin,"
    say "which isn't on your PATH. Add:"
    say "export PATH=\"$gbin:\$PATH\""
    say "to ~/.profile to use it later."
  fi
}

check_claude() {
  step "Step 3 of 6: Claude Code"
  if [ "$NO_CLAUDE" = 1 ]; then
    say "Skipped (--no-claude)."
    note "Claude Code: skipped"
    return 0
  fi
  npm_bin_on_path
  if command -v claude >/dev/null 2>&1; then
    if claude_runs; then
      ok "Claude Code $CLAUDE_VER"
      CLAUDE_OK=1; note "Claude Code: OK"; return 0
    fi
    warn "claude is here but won't start."
  else
    say "REA plugs into a coding agent."
    say "Claude Code isn't installed."
    say "Install it with npm? It's free"
    say "to install; you sign in with"
    say "your Claude account the first"
    say "time you run 'claude'."
    if ask "Install Claude Code now?"; then
      # Claude Code needs bash on Alpine; ripgrep helps search.
      apk add bash ripgrep libgcc libstdc++ >/dev/null 2>&1
      npm_major=$(npm -v 2>/dev/null | cut -d. -f1)
      if [ "${npm_major:-0}" -ge 12 ] 2>/dev/null; then
        warn "npm $npm_major: Claude's docs have"
        say "a special fix for npm 12. See"
        say "code.claude.com, troubleshoot."
      fi
      if npm install -g @anthropic-ai/claude-code@latest; then
        npm_bin_on_path
        if claude_runs; then
          ok "Claude Code $CLAUDE_VER"
          CLAUDE_OK=1; note "Claude Code: OK"; return 0
        fi
      fi
      bad "Claude Code installed but"
      say "won't start on this phone."
    else
      say "OK, not installing it."
    fi
  fi
  warn "Going on without Claude Code."
  say "REA still works from the"
  say "command line (rea-agents CLI)."
  note "Claude Code: not used (CLI only)"
  return 0
}

# ---------- 4. REA setup ----------
REA_CONFIGURED=0
run_rea_setup() {
  step "Step 4 of 6: REA setup"
  mkdir -p "$WORK_DIR"
  cd "$WORK_DIR" || exit 1
  if [ "$CLAUDE_OK" != 1 ]; then
    say "No agent to connect, so REA's"
    say "agent setup is skipped. The"
    say "CLI needs no setup."
    note "REA agent setup: skipped"
    return 0
  fi
  say "REA will show its plan for"
  say "Claude Code. Read it, then"
  say "approve or cancel. It backs up"
  say "your config first."
  if [ "$PLAN_ONLY" = 1 ]; then
    npx --yes "$REA_PKG" setup --client claude_code --dry-run
    rc=$?
    note "REA setup: plan shown only"
    return 0
  fi
  # No --yes: you approve REA's plan yourself.
  if [ -r /dev/tty ]; then
    npx --yes "$REA_PKG" setup --client claude_code </dev/tty
  else
    npx --yes "$REA_PKG" setup --client claude_code
  fi
  rc=$?
  if [ "$rc" = 0 ]; then
    ok "REA setup finished"
    REA_CONFIGURED=1
    note "REA setup: done (restart claude)"
  else
    bad "REA setup exit code $rc"
    note "REA setup: FAIL ($rc)"
  fi
}

# ---------- 5. REA doctor ----------
DOCTOR_OK=0
run_doctor() {
  step "Step 5 of 6: REA doctor"
  mkdir -p "$WORK_DIR"
  cd "$WORK_DIR" || exit 1
  report="$WORK_DIR/doctor-report.json"
  if [ "$REA_CONFIGURED" = 1 ] || \
     { [ "$DOCTOR_ONLY" = 1 ] && command -v claude >/dev/null 2>&1; }
  then
    set -- --client claude_code
  else
    set --
  fi
  say "Checking (first run downloads"
  say "REA, about a minute)..."
  npx --yes "$REA_PKG" doctor "$@" --json >"$report" 2>/dev/null
  rc=$?
  # Print a short summary from the JSON with Node.js itself.
  node - "$report" <<'JS'
const fs = require("fs");
const W = 34;
const wrap = (t) => {
  const out = []; let line = "";
  for (const w of String(t).split(/\s+/)) {
    if ((line + " " + w).trim().length > W) { out.push(line); line = w; }
    else line = (line + " " + w).trim();
  }
  if (line) out.push(line);
  return out;
};
let d;
try { d = JSON.parse(fs.readFileSync(process.argv[2], "utf8")); }
catch (e) { console.log("     Could not read doctor output."); process.exit(3); }
const show = (c, req, max) => {
  const tag = c.ok ? "[OK]" : (req ? "[NO]" : "[--]");
  const det = c.detail ? ": " + String(c.detail).slice(0, 30) : "";
  console.log(`${tag} ${c.name}${det}`);
  if (!c.ok && c.remediation)
    for (const l of wrap(c.remediation).slice(0, max)) console.log("     " + l);
};
const explicit = d.scope && d.scope.mode === "explicit";
if (explicit) {
  console.log("Required for Claude Code:");
  for (const c of d.scope_checks || []) show(c, true, 6);
  console.log(d.healthy ? "Doctor: PASS" : "Doctor: FAIL");
  process.exit(d.healthy ? 0 : 1);
}
// No agent connected: only Node.js matters for the CLI.
// Engine checks (Ghidra, Hopper...) always fail on a phone.
const node = (d.checks || []).find(c => c.name === "node");
if (node) show(node, true, 4);
console.log("     (No agent connected, so the");
console.log("     engine checks are skipped.)");
process.exit(node && node.ok ? 0 : 1);
JS
  prc=$?
  if [ "$prc" = 0 ]; then
    DOCTOR_OK=1
    if [ "$#" -gt 0 ]; then note "REA doctor: PASS"
    else note "REA check (Node.js): PASS"; fi
  else
    note "REA doctor: FAIL (exit $rc)"
    say "Full report: $report"
  fi
}

# ---------- 6. sample + what works here ----------
SAMPLE_OK=0
make_sample() {
  step "Step 6 of 6: Try it"
  mkdir -p "$SAMPLE_DIR"
  if [ ! -f "$SAMPLE_DIR/package.json" ]; then
    cat >"$SAMPLE_DIR/package.json" <<'J'
{ "name": "rea-sample", "version": "1.0.0", "main": "index.js" }
J
    cat >"$SAMPLE_DIR/index.js" <<'J'
// A tiny app for REA to look inside.
const SPEED_START = 6;
const SPEED_STEP = 0.001;
function nextSpeed(s) { return s < 13 ? s + SPEED_STEP : s; }
module.exports = { SPEED_START, nextSpeed };
J
  fi
  ok "Sample app: $SAMPLE_DIR"
  say "Test run: REA reads the sample"
  say "(takes a minute)..."
  cd "$WORK_DIR" || exit 1
  out="$WORK_DIR/sample-result.json"
  npx --yes "$REA_PKG" analyze-javascript-application \
    "$SAMPLE_DIR" --json >"$out" 2>/dev/null
  rc=$?
  if [ "$rc" = 0 ]; then
    SAMPLE_OK=1
    ok "REA analyzed the sample app"
    note "Sample analysis: PASS"
  else
    bad "Sample analysis failed ($rc)"
    node -e '
      try {
        const d = JSON.parse(require("fs").readFileSync(process.argv[1]));
        const m = String(d.message || d.error || "").split("\n")[0];
        const w = m.slice(0, 160).match(/.{1,34}(\s|$)/g) || [];
        for (const l of w) console.log("     " + l.trim());
      } catch (e) {}' "$out"
    say "Details: $out"
    note "Sample analysis: FAIL"
  fi
  say "Try it yourself (one line):"
  echo ""
  echo "npx -y rea-agents analyze-javascript-application $SAMPLE_DIR --json"
  echo ""
}

print_scope() {
  printf '\n%sWorks on this phone%s\n' "$C_G" "$C_0"
  say "- JavaScript / Electron apps"
  say "- .NET assemblies (static)"
  say "- APK signatures, Flutter facts"
  say "- Go / Rust / ELF / PE headers"
  say "- Unity IL2CPP, Godot PCK, ROMs"
  say "- SQLite, HAR network captures"
  say "- Archives (zip, tar, deb...)"
  printf '%sMaybe (untested)%s\n' "$C_Y" "$C_0"
  say "- Websites: needs Chromium"
  say "  (apk add chromium, ~300 MB)"
  printf '%sNeeds your PC%s\n' "$C_R" "$C_0"
  say "- Decompiling native programs"
  say "  (Ghidra, Hopper, IDA)"
  say "- Decompiling APK code (JADX)"
  say "- Live terminal capture"
}

# ---------- main ----------
if [ "$DOCTOR_ONLY" = 1 ]; then
  command -v node >/dev/null 2>&1 || {
    bad "Node.js isn't installed yet."
    say "Run without --doctor-only."
    exit 1; }
  run_doctor
  [ "$DOCTOR_OK" = 1 ] && exit 0 || exit 1
fi

install_packages
fix_node
note "Node.js: OK ($(node_version))"
check_claude
run_rea_setup
run_doctor
make_sample
print_scope

printf '\n%s== Summary%s' "$C_B" "$C_0"
echo "$SUMMARY" | sed 's/^/  /'
if [ "$REA_CONFIGURED" = 1 ]; then
  echo ""
  say "Next: start Claude Code with"
  say "'claude' in a project folder"
  say "and ask it to use REA."
fi
if [ "$DOCTOR_OK" = 1 ] && [ "$SAMPLE_OK" = 1 ]; then
  ok "All set."
  exit 0
fi
warn "Not everything passed; see above."
exit 1
