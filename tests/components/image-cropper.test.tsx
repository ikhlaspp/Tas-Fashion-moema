import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import ImageCropper from "@/components/admin/image-cropper";

vi.mock("react-easy-crop", () => ({ default: () => <div data-testid="image-crop-surface" /> }));
afterEach(cleanup);

it("keeps the portal out of server HTML and mounts it safely after hydration", async () => {
  const view = <ImageCropper imageSrc="/fixture.jpg" aspect={3 / 4} onCropComplete={vi.fn()} onCancel={vi.fn()} />;
  const html = renderToString(view);
  expect(html).toBe("");
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.appendChild(container);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const rendered = render(view, { container, hydrate: true });
  expect(await screen.findByRole("button", { name: "Terapkan" })).toBeVisible();
  expect(screen.getByTestId("image-crop-surface")).toBeInTheDocument();
  expect(error).not.toHaveBeenCalled();
  rendered.unmount();
  container.remove();
  error.mockRestore();
});
