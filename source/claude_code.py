"""Run figure drafts through Claude Code (the `claude` CLI), signed in with the person's Claude subscription.

No API key is involved: the CLI uses its own login (`claude auth login`). Each run gets a scratch folder holding
only the request and the icon list, and Claude Code may only *read* files there (no shell, no edits, no web).
"""

import glob
import json
import os
import re
import shlex
import shutil
import subprocess
import time
from pathlib import Path


INSTALL_CMD = "curl -fsSL https://claude.ai/install.sh | bash"

def _version_key(path: str):
    m = re.search(r"/(\d+(?:\.\d+)+)/", path)
    return tuple(int(x) for x in m.group(1).split(".")) if m else (0,)


def find_cli() -> str | None:
    """The installed `claude` CLI, else the copy bundled with the Claude desktop app."""
    home = Path.home()
    for c in (shutil.which("claude"), home / ".local/bin/claude", home / ".claude/local/claude",
              "/opt/homebrew/bin/claude", "/usr/local/bin/claude"):
        if c and os.access(c, os.X_OK):
            return str(c)
    # the desktop app's own copy; its layout changes between releases (2.1.281: <version>/claude.app,
    # 2.1.286: <version>/<build id>/claude.app), so look a level or two deep
    base = home / "Library/Application Support/Claude/claude-code"
    bundled = [p for pat in ("*/claude.app", "*/*/claude.app", "*/*/*/claude.app")
               for p in glob.glob(str(base / pat / "Contents/MacOS/claude"))]
    bundled = [b for b in bundled if os.access(b, os.X_OK)]
    return max(bundled, key=_version_key) if bundled else None


def _env() -> dict:
    env = dict(os.environ)
    env.pop("ANTHROPIC_API_KEY", None)   # use the subscription login, never an API key by accident
    return env


_status_cache: dict = {"t": 0.0, "value": None}


def status(refresh: bool = False) -> dict:
    """{found, path, logged_in, method}. Cheap: `claude auth status` makes no model call."""
    if not refresh and _status_cache["value"] and time.time() - _status_cache["t"] < 60:
        return _status_cache["value"]
    cli = find_cli()
    value = {"found": bool(cli), "path": cli, "logged_in": False, "method": None}
    if cli:
        try:
            out = subprocess.run([cli, "auth", "status", "--json"], capture_output=True, text=True, timeout=20,
                                 stdin=subprocess.DEVNULL, env=_env())
            info = json.loads(out.stdout or "{}")
            value["logged_in"] = bool(info.get("loggedIn"))
            value["method"] = info.get("authMethod")
        except (subprocess.SubprocessError, json.JSONDecodeError, OSError):
            pass
    _status_cache.update(t=time.time(), value=value)
    return value


def open_terminal(command: str) -> None:
    """Run a command in a new Terminal window (for the one-time install / sign-in the person does themselves)."""
    safe = command.replace("\\", "\\\\").replace('"', '\\"')
    subprocess.run(["osascript", "-e", 'tell application "Terminal" to activate',
                    "-e", f'tell application "Terminal" to do script "{safe}"'], check=False)


def login_command() -> str:
    cli = find_cli()
    if cli:
        return f"{shlex.quote(cli)} auth login --claudeai"
    return f"{INSTALL_CMD} && ~/.local/bin/claude auth login --claudeai"


def run(prompt: str, work: Path, timeout: int) -> str:
    """Run Claude Code headless in `work`, read-only. Returns the final text, or raises RuntimeError."""
    cli = find_cli()
    if not cli:
        raise RuntimeError("Claude Code isn't installed. Open ⚙ Settings to set it up.")
    cmd = [cli, "-p", prompt, "--output-format", "json",
           "--allowedTools", "Read", "Glob", "--permission-mode", "dontAsk",
           "--strict-mcp-config", "--setting-sources", "project", "--no-session-persistence"]
    import lifecycle   # Claude Code runs in its own process group and never outlives Paper Reader
    proc = lifecycle.popen(cmd, cwd=work, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                           stdin=subprocess.DEVNULL, env=_env())
    try:
        stdout, stderr = proc.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(proc.pid, 15)
        proc.communicate()
        raise RuntimeError(f"Claude Code took longer than {timeout // 60} minutes and was stopped.")
    out = subprocess.CompletedProcess(cmd, proc.returncode, stdout, stderr)
    try:
        res = json.loads(out.stdout.strip().splitlines()[-1])
    except (json.JSONDecodeError, IndexError):
        raise RuntimeError("Claude Code didn't return a result. " + (out.stderr.strip()[-300:] or ""))
    text = (res.get("result") or "").strip()
    if res.get("is_error"):
        if "login" in text.lower() or "logged in" in text.lower():
            _status_cache["value"] = None
            raise RuntimeError("Claude Code isn't signed in. Open ⚙ Settings → Sign in to Claude.")
        raise RuntimeError(f"Claude Code: {text or 'unknown error'}")
    return text


def extract_json(text: str) -> dict:
    m = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, re.S)
    raw = m.group(1) if m else text[text.find("{"): text.rfind("}") + 1]
    return json.loads(raw)
