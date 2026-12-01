import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchImageAsDataUrl, findLogoTrimBounds } from "./tenantLogoClient";

function createRgba(width: number, height: number, fill: [number, number, number, number]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = fill[0];
    data[i * 4 + 1] = fill[1];
    data[i * 4 + 2] = fill[2];
    data[i * 4 + 3] = fill[3];
  }
  return data;
}

function paintRect(
  data: Uint8ClampedArray,
  canvasWidth: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: [number, number, number, number],
) {
  for (let py = y; py < y + h; py += 1) {
    for (let px = x; px < x + w; px += 1) {
      const idx = (py * canvasWidth + px) * 4;
      data[idx] = color[0];
      data[idx + 1] = color[1];
      data[idx + 2] = color[2];
      data[idx + 3] = color[3];
    }
  }
}

describe("findLogoTrimBounds", () => {
  it("recorta márgenes transparentes dejando 2px de resguardo", () => {
    const data = createRgba(100, 60, [0, 0, 0, 0]);
    paintRect(data, 100, 20, 15, 50, 20, [200, 0, 0, 255]);

    expect(findLogoTrimBounds(data, 100, 60)).toEqual({
      x: 18,
      y: 13,
      width: 54,
      height: 24,
    });
  });

  it("recorta márgenes blancos uniformes cuando el fondo es blanco", () => {
    const data = createRgba(100, 60, [255, 255, 255, 255]);
    paintRect(data, 100, 30, 20, 40, 10, [10, 10, 10, 255]);

    expect(findLogoTrimBounds(data, 100, 60)).toEqual({
      x: 28,
      y: 18,
      width: 44,
      height: 14,
    });
  });

  it("no recorta cuando el fondo de las esquinas es de color sólido oscuro", () => {
    const data = createRgba(80, 40, [20, 20, 20, 255]);
    paintRect(data, 80, 10, 10, 60, 20, [255, 255, 255, 255]);

    expect(findLogoTrimBounds(data, 80, 40)).toEqual({
      x: 0,
      y: 0,
      width: 80,
      height: 40,
    });
  });
});

describe("fetchImageAsDataUrl", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("descarga la imagen y la convierte a data URL", async () => {
    const blob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: () => Promise.resolve(blob),
    });
    vi.stubGlobal("fetch", fetchMock);

    const dataUrl = await fetchImageAsDataUrl("/api/tenant/logo?v=abc.png");

    expect(fetchMock).toHaveBeenCalledWith("/api/tenant/logo?v=abc.png");
    expect(dataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it("devuelve null cuando la respuesta no es ok o falla fetch", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    expect(await fetchImageAsDataUrl("/api/tenant/logo?v=abc.png")).toBeNull();

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
    expect(await fetchImageAsDataUrl("/api/tenant/logo?v=abc.png")).toBeNull();
  });
});
