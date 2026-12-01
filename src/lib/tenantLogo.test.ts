import { describe, expect, it } from "vitest";
import { fitLogoInBox, getTenantLogoUrl, inspectTenantLogoImage } from "./tenantLogo";

// PNG mínimo válido de 200x50 px (cabecera PNG + chunk IHDR).
function makePngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0x00, 0x00, 0x00, 0x0d], 8);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12); // IHDR
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

// JPEG mínimo válido con marcador SOF0 y dimensiones width x height.
function makeJpegHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(15);
  bytes[0] = 0xff;
  bytes[1] = 0xd8; // SOI
  bytes[2] = 0xff;
  bytes[3] = 0xc0; // SOF0
  const view = new DataView(bytes.buffer);
  view.setUint16(4, 11, false); // segment length
  bytes[6] = 8; // precision
  view.setUint16(7, height, false);
  view.setUint16(9, width, false);
  bytes[11] = 3;
  return bytes;
}

describe("tenantLogo helpers", () => {
  it("construye la URL con parámetro de versión codificado", () => {
    expect(getTenantLogoUrl("ten-1/tenant/abc.png")).toBe(
      "/api/tenant/logo?v=ten-1%2Ftenant%2Fabc.png",
    );
    expect(getTenantLogoUrl(null)).toBeNull();
    expect(getTenantLogoUrl("   ")).toBeNull();
  });

  it("inspecciona PNG y JPEG válidos y devuelve sus dimensiones", () => {
    expect(inspectTenantLogoImage(makePngHeader(400, 100))).toEqual({
      mimeType: "image/png",
      extension: "png",
      width: 400,
      height: 100,
    });
    expect(inspectTenantLogoImage(makeJpegHeader(320, 80))).toEqual({
      mimeType: "image/jpeg",
      extension: "jpg",
      width: 320,
      height: 80,
    });
  });

  it("rechaza bytes que no corresponden a PNG ni JPEG válidos o tienen dimensiones inválidas", () => {
    expect(inspectTenantLogoImage(new Uint8Array([1, 2, 3, 4]))).toBeNull();
    expect(inspectTenantLogoImage(makePngHeader(0, 100))).toBeNull();
    expect(inspectTenantLogoImage(makePngHeader(9000, 100))).toBeNull();
    expect(inspectTenantLogoImage(makeJpegHeader(0, 50))).toBeNull();
  });

  it("ajusta proporcionalmente un logo horizontal dentro de una caja", () => {
    const fittedCenter = fitLogoInBox(400, 100, { x: 50, y: 732, width: 216, height: 56 }, "center");
    expect(fittedCenter.width).toBe(216);
    expect(fittedCenter.height).toBe(54);
    expect(fittedCenter.x).toBe(50);
    expect(fittedCenter.y).toBe(733);

    const fittedSquareLeft = fitLogoInBox(100, 100, { x: 38, y: 783, width: 160, height: 28 }, "left");
    expect(fittedSquareLeft.x).toBe(38);
    expect(fittedSquareLeft.y).toBe(783);
    expect(fittedSquareLeft.width).toBeCloseTo(28, 6);
    expect(fittedSquareLeft.height).toBeCloseTo(28, 6);
  });
});
