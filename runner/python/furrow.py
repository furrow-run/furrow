"""Furrow from Python: a small add-on that calls the runner (Node) and gives you the results.

    from furrow import run
    result = run(agent="python my_agent.py", tasks="app_xxxx", tries=2, key=os.environ["FURROW_API_KEY"])
    print(result["summary"]["passRate"])

Needs Node 22+ (the runner is `npx furrow`). Set FURROW_CLI to use another way of starting it.
Everything runs on this computer; only the summary is uploaded (with a key).
"""
import json
import os
import shlex
import subprocess

__all__ = ["run", "resume", "FurrowError"]


class FurrowError(RuntimeError):
    pass


def _cli():
    custom = os.environ.get("FURROW_CLI")
    return shlex.split(custom, posix=os.name != "nt") if custom else ["npx", "--yes", "furrow"]


def _call(args):
    proc = subprocess.run(_cli() + args + ["--json"], capture_output=True, text=True, shell=os.name == "nt" and not os.environ.get("FURROW_CLI"))
    lines = [l for l in proc.stdout.strip().splitlines() if l.startswith("{")]
    if proc.returncode != 0 or not lines:
        raise FurrowError((proc.stdout + proc.stderr).strip()[-2000:] or "the runner failed")
    return json.loads(lines[-1])


def run(agent, tasks, tries=1, mode="tools", concurrency=None, name=None, key=None, api=None):
    """Runs your agent on a plugged-in app's tasks ("app_xxxx" or "app_xxxx/<task id>", or a list) and returns
    {"run": {...}, "summary": {...}}."""
    if isinstance(tasks, (list, tuple)):
        tasks = ",".join(tasks)
    args = ["run", "--agent", agent, "--tasks", tasks, "--tries", str(tries), "--mode", mode]
    if concurrency:
        args += ["--concurrency", str(concurrency)]
    if name:
        args += ["--name", name]
    if key:
        args += ["--key", key]
    if api:
        args += ["--api", api]
    return _call(args)


def resume(run_id, key=None, api=None):
    """Finishes a run that was stopped."""
    args = ["resume", run_id]
    if key:
        args += ["--key", key]
    if api:
        args += ["--api", api]
    return _call(args)
