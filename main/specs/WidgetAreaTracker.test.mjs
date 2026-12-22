// Run from main with ../renderer/node_modules/.bin/vitest run specs
import { EventEmitter } from "node:events";
import { beforeEach, expect, test, vi } from "vitest";
import { uIOhook } from "uiohook-napi";
import { WidgetAreaTracker } from "../src/windowing/WidgetAreaTracker";

vi.mock("uiohook-napi", async () => {
  const { EventEmitter } = await import("node:events");
  return { uIOhook: new EventEmitter() };
});
vi.mock("electron", () => ({
  screen: {
    getDisplayNearestPoint: () => ({
      bounds: { x: 0, y: 0 },
      nativeOrigin: { x: 0, y: 0 },
      scaleFactor: 1,
    }),
  },
}));

const server = new EventEmitter();
const overlay = {
  isInteractable: true,
  assertOverlayActive: vi.fn(),
  assertGameActive: vi.fn(),
};
new WidgetAreaTracker({ onEventAnyClient: server.on.bind(server) }, overlay);

function open() {
  server.emit("OVERLAY->MAIN::track-area", {
    from: { x: 0, y: 5 },
    area: { x: 50, y: 0, width: 50, height: 10 },
    closeThreshold: 10,
    dpr: 1,
    holdKey: "Ctrl",
  });
}

function move(x, ctrlKey = false) {
  uIOhook.emit("mousemove", { x, y: 5, ctrlKey });
}

beforeEach(() => {
  vi.clearAllMocks();
  overlay.isInteractable = true;
  open();
});

const linuxTest = test.runIf(process.platform === "linux");

linuxTest("Ctrl allows approach, then only leaving returns focus", () => {
  move(40, true);
  move(55, true);
  move(60);
  expect(overlay.assertGameActive).not.toHaveBeenCalled();
  move(40, true);
  expect(overlay.assertGameActive).toHaveBeenCalledOnce();
  expect(uIOhook.listenerCount("mousemove")).toBe(0);
});

linuxTest("each check allows movement up to the threshold before entry", () => {
  move(55, true);
  open();
  move(10);
  expect(overlay.assertGameActive).not.toHaveBeenCalled();
  move(11);
  expect(overlay.assertGameActive).toHaveBeenCalledOnce();
});

linuxTest("clicking inside stops auto-hide", () => {
  uIOhook.emit("mousedown", { x: 55, y: 5 });
  move(40);
  expect(overlay.assertGameActive).not.toHaveBeenCalled();
});

linuxTest("clicking outside returns focus even during approach", () => {
  uIOhook.emit("mousedown", { x: 5, y: 5 });
  expect(overlay.assertGameActive).toHaveBeenCalledOnce();
});

linuxTest("losing focus cancels tracking instead of reactivating", () => {
  overlay.isInteractable = false;
  move(55, true);
  expect(overlay.assertOverlayActive).not.toHaveBeenCalled();
  expect(uIOhook.listenerCount("mousemove")).toBe(0);
});

linuxTest("without early focus, Ctrl and entry activate the overlay", () => {
  overlay.isInteractable = false;
  open();
  move(40, true);
  expect(overlay.assertOverlayActive).not.toHaveBeenCalled();
  move(55, true);
  expect(overlay.assertOverlayActive).toHaveBeenCalledOnce();
});
