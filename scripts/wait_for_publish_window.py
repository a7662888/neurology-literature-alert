#!/usr/bin/env python3
"""Keep an early GitHub Actions wake-up from publishing before 07:30 Taipei."""

from __future__ import annotations

import argparse
import os
import time
from datetime import datetime, timedelta, timezone


TAIPEI = timezone(timedelta(hours=8))
TARGET_HOUR = 7
TARGET_MINUTE = 30
# Cloudflare cron dispatches at 06:55 Taipei, 35 minutes before the window;
# allow waiting that long (plus slack). Runs landing even earlier are delayed
# GitHub schedules for a previous day and skip quietly instead.
MAX_WAIT_SECONDS = 45 * 60


class TooEarly(Exception):
    """A delayed GitHub schedule landed long before the next publish window."""


def wait_seconds(now: datetime) -> int:
    local_now = now.astimezone(TAIPEI)
    target = local_now.replace(
        hour=TARGET_HOUR,
        minute=TARGET_MINUTE,
        second=0,
        microsecond=0,
    )
    if local_now >= target:
        return 0
    seconds = int((target - local_now).total_seconds())
    if seconds > MAX_WAIT_SECONDS:
        raise TooEarly(
            f"Refusing to wait {seconds} seconds; scheduled wake-up is unexpectedly early"
        )
    return seconds


def set_output(name: str, value: str) -> None:
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as handle:
            handle.write(f"{name}={value}\n")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--now", help="ISO timestamp used for deterministic tests")
    parser.add_argument("--no-sleep", action="store_true")
    args = parser.parse_args()

    now = datetime.fromisoformat(args.now) if args.now else datetime.now(timezone.utc)
    try:
        seconds = wait_seconds(now)
    except TooEarly as exc:
        # GitHub delays scheduled runs by many hours; a run for "yesterday" can
        # land after midnight Taipei. Skip quietly instead of failing the job
        # (and emailing a failure notice); the next on-time trigger publishes.
        print(f"Skipping this run: {exc}")
        set_output("skip", "true")
        return 0
    set_output("skip", "false")
    print(f"Seconds until 07:30 Asia/Taipei: {seconds}")
    if seconds and not args.no_sleep:
        time.sleep(seconds)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
