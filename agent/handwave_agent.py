#!/usr/bin/env python3
"""HANDWAVE desktop agent.

Pairs with the HANDWAVE site on your phone through the relay and turns hand
gestures into real mouse input on this computer:
  point  -> move the mouse        pinch -> left click
  palm sweep -> scroll            fist  -> pause (handled on the phone)

Only small JSON messages (cursor position, click, scroll) arrive here. The
camera image never leaves the phone.

Usage:  python3 handwave_agent.py            (prints a pairing code)
        python3 handwave_agent.py --dry-run  (print actions, do not touch the mouse)
"""
from __future__ import annotations

import argparse
import asyncio
import json
import sys
import time

DEFAULT_RELAY = "wss://handwave-relay.onrender.com/ws"


class Mouse:
    """Thin wrapper so --dry-run can work without a display or pyautogui."""

    def __init__(self, dry_run: bool):
        self.dry = dry_run
        if dry_run:
            self.width, self.height = 1920, 1080
            return
        import pyautogui  # imported lazily: needs a desktop session

        pyautogui.PAUSE = 0  # no artificial delay between calls
        # The phone can legitimately put the cursor in a corner, so disable
        # pyautogui's corner fail-safe. Stop the agent with Ctrl+C instead.
        pyautogui.FAILSAFE = False
        self.pg = pyautogui
        self.width, self.height = pyautogui.size()

    def move(self, x: float, y: float):
        if not self.dry:
            self.pg.moveTo(x, y, _pause=False)

    def click(self, x: float, y: float):
        print(f"click at {int(x)},{int(y)}", flush=True)
        if not self.dry:
            self.pg.click(x, y)

    def scroll(self, amount: int):
        if not self.dry:
            self.pg.scroll(amount)


class Agent:
    def __init__(self, mouse: Mouse, scroll_step: int):
        self.mouse = mouse
        self.scroll_step = scroll_step
        self.target = (mouse.width / 2, mouse.height / 2)
        self.pos = self.target
        self.active = False  # true while the phone sends positions
        self.last_move_at = 0.0
        self.moves = 0

    def handle(self, msg: dict):
        t = msg.get("t")
        if t == "move":
            x = min(1.0, max(0.0, float(msg.get("x", 0.5))))
            y = min(1.0, max(0.0, float(msg.get("y", 0.5))))
            self.target = (x * (self.mouse.width - 1), y * (self.mouse.height - 1))
            if not self.active:
                self.pos = self.target
            self.active = True
            self.last_move_at = time.monotonic()
            self.moves += 1
            if self.mouse.dry and self.moves % 30 == 1:
                print(f"move -> {int(self.target[0])},{int(self.target[1])}", flush=True)
        elif t == "click":
            # Click where the phone says the cursor is, so smoothing lag never misplaces it.
            if "x" in msg and "y" in msg:
                self.handle({"t": "move", "x": msg["x"], "y": msg["y"]})
                self.pos = self.target
                self.mouse.move(*self.pos)
            self.mouse.click(*self.pos)
        elif t == "scroll":
            direction = 1 if int(msg.get("dir", 1)) > 0 else -1
            print("scroll " + ("down" if direction > 0 else "up"), flush=True)
            asyncio.get_running_loop().create_task(self.smooth_scroll(direction))
        elif t == "state":
            print("paused on phone" if msg.get("paused") else "resumed on phone", flush=True)
        elif t == "hand-lost":
            self.active = False

    async def smooth_scroll(self, direction: int):
        # pyautogui: positive = up. Spread over a few steps so it feels smooth.
        steps = 6
        per = max(1, round(self.scroll_step / steps))
        for _ in range(steps):
            self.mouse.scroll(-direction * per)
            await asyncio.sleep(0.03)

    async def render_loop(self):
        """Interpolate toward the latest target at ~120 Hz for smooth motion."""
        while True:
            if self.active:
                if time.monotonic() - self.last_move_at > 0.5:
                    self.active = False  # hand gone: leave the mouse where it is
                tx, ty = self.target
                px, py = self.pos
                nx, ny = px + (tx - px) * 0.35, py + (ty - py) * 0.35
                if abs(nx - px) > 0.3 or abs(ny - py) > 0.3:
                    self.pos = (nx, ny)
                    self.mouse.move(nx, ny)
            await asyncio.sleep(1 / 120)


async def run(relay: str, agent: Agent):
    import websockets

    url = relay + ("&" if "?" in relay else "?") + "role=agent"
    delay = 2
    while True:
        try:
            print("Connecting to relay… (the first connection can take up to a minute while it wakes up)", flush=True)
            async with websockets.connect(url, open_timeout=90, ping_interval=20) as ws:
                delay = 2
                await ws.send(json.dumps({"t": "screen", "w": agent.mouse.width, "h": agent.mouse.height}))
                async for raw in ws:
                    try:
                        msg = json.loads(raw)
                    except ValueError:
                        continue
                    if msg.get("t") == "hello":
                        code = msg["code"]
                        print("\n" + "=" * 44)
                        print(f"   Pairing code:   {code[:3]} {code[3:]}")
                        print("   On your phone: HANDWAVE → Computer → enter the code")
                        print("=" * 44 + "\n", flush=True)
                    elif msg.get("t") == "paired":
                        print("Phone connected. Point to move, pinch to click, sweep a palm to scroll.", flush=True)
                        await ws.send(json.dumps({"t": "screen", "w": agent.mouse.width, "h": agent.mouse.height}))
                    elif msg.get("t") == "peer-left":
                        agent.active = False
                        print("Phone disconnected. Waiting for it to reconnect with the same code…", flush=True)
                    else:
                        agent.handle(msg)
        except (OSError, asyncio.TimeoutError) as err:
            print(f"Relay unreachable ({err}). Retrying in {delay}s…", flush=True)
        except Exception as err:  # websockets.ConnectionClosed and friends
            print(f"Connection closed ({err}). Reconnecting in {delay}s…", flush=True)
        await asyncio.sleep(delay)
        delay = min(delay * 2, 30)


async def main():
    parser = argparse.ArgumentParser(description="HANDWAVE desktop agent")
    parser.add_argument("--relay", default=DEFAULT_RELAY, help="relay WebSocket URL")
    parser.add_argument("--scroll", type=int, default=10, help="scroll amount per palm sweep")
    parser.add_argument("--dry-run", action="store_true", help="print actions instead of moving the mouse")
    args = parser.parse_args()

    try:
        mouse = Mouse(args.dry_run)
    except Exception as err:
        print(f"Could not access the mouse: {err}", file=sys.stderr)
        print("On macOS, allow your terminal in System Settings → Privacy & Security → Accessibility.", file=sys.stderr)
        sys.exit(1)
    agent = Agent(mouse, args.scroll)
    print(f"HANDWAVE agent · screen {mouse.width}×{mouse.height}" + (" · dry run" if args.dry_run else ""), flush=True)
    await asyncio.gather(agent.render_loop(), run(args.relay, agent))


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nStopped.")
