import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { useIsMobile } from "@/hooks/use-mobile";

function Viewport() {
  return <span>{useIsMobile() ? "mobile" : "desktop"}</span>;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("uses a stable server snapshot, tracks viewport changes and unsubscribes", () => {
  let notify: (() => void) | undefined;
  const query = {
    matches: true,
    addEventListener: vi.fn((_event: string, listener: () => void) => { notify = listener; }),
    removeEventListener: vi.fn(),
  };
  const matchMedia = vi.fn(() => query as unknown as MediaQueryList);
  vi.stubGlobal("matchMedia", matchMedia);
  expect(renderToString(<Viewport />)).toContain("desktop");
  expect(matchMedia).not.toHaveBeenCalled();
  const view = render(<Viewport />);
  expect(screen.getByText("mobile")).toBeInTheDocument();
  act(() => {
    query.matches = false;
    notify?.();
  });
  expect(screen.getByText("desktop")).toBeInTheDocument();
  view.unmount();
  expect(query.removeEventListener).toHaveBeenCalledWith("change", expect.any(Function));
});
