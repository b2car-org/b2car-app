import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  createClient: vi.fn(),
  getTenantLogo: vi.fn(),
  updateTenantLogoPath: vi.fn(),
  validateTenantLogoFile: vi.fn(),
  uploadTenantLogoToStorage: vi.fn(),
  removeTenantLogoFromStorage: vi.fn(),
  downloadTenantLogo: vi.fn(),
}));

vi.mock("@/lib/requirePermission", () => ({
  requirePermission: mocks.requirePermission,
}));

vi.mock("@/supabase/server", () => ({
  createClient: mocks.createClient,
}));

vi.mock("../tenantService", () => ({
  tenantService: {
    getTenantLogo: mocks.getTenantLogo,
    updateTenantLogoPath: mocks.updateTenantLogoPath,
  },
}));

vi.mock("@/lib/tenantLogoStorage", () => ({
  TenantLogoValidationError: class TenantLogoValidationError extends Error {},
  validateTenantLogoFile: mocks.validateTenantLogoFile,
  uploadTenantLogoToStorage: mocks.uploadTenantLogoToStorage,
  removeTenantLogoFromStorage: mocks.removeTenantLogoFromStorage,
  downloadTenantLogo: mocks.downloadTenantLogo,
}));

import { DELETE, GET, POST } from "./route";

const VALID_TENANT_ID = "22222222-2222-4222-8222-222222222222";

function makeSupabase(authenticated = true) {
  return {
    auth: {
      getClaims: vi.fn().mockResolvedValue(
        authenticated
          ? { data: { claims: { sub: "user-1", tenant_id: VALID_TENANT_ID } }, error: null }
          : { data: { claims: null }, error: new Error("No auth") },
      ),
    },
  };
}

describe("API /api/tenant/logo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requirePermission.mockResolvedValue(null);
    mocks.createClient.mockResolvedValue(makeSupabase(true));
  });

  describe("GET", () => {
    it("responde 401 si no hay sesión autenticada", async () => {
      mocks.createClient.mockResolvedValue(makeSupabase(false));
      const req = new Request("http://localhost/api/tenant/logo") as unknown as NextRequest;
      const res = await GET(req);
      expect(res.status).toBe(401);
    });

    it("responde 404 si el negocio no tiene logo_path", async () => {
      mocks.getTenantLogo.mockResolvedValue({
        data: { id: VALID_TENANT_ID, logo_path: null },
        error: null,
      });
      const req = new Request("http://localhost/api/tenant/logo") as unknown as NextRequest;
      const res = await GET(req);
      expect(res.status).toBe(404);
    });

    it("sirve el binario del logo con cache immutable cuando coincide la versión", async () => {
      const logoPath = `${VALID_TENANT_ID}/tenant/arturo.png`;
      mocks.getTenantLogo.mockResolvedValue({
        data: { id: VALID_TENANT_ID, logo_path: logoPath },
        error: null,
      });
      mocks.downloadTenantLogo.mockResolvedValue({
        bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
        mimeType: "image/png",
        extension: "png",
        width: 200,
        height: 60,
      });

      const req = new Request(
        `http://localhost/api/tenant/logo?v=${encodeURIComponent(logoPath)}`,
      ) as unknown as NextRequest;
      const res = await GET(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("image/png");
      expect(res.headers.get("Cache-Control")).toContain("immutable");
    });
  });

  describe("POST", () => {
    it("rechaza con la respuesta de permiso si falta configuracion:taller:view", async () => {
      mocks.requirePermission.mockResolvedValue(Response.json({ error: "Forbidden" }, { status: 403 }));
      const formData = new FormData();
      const req = { formData: async () => formData } as unknown as NextRequest;
      const res = await POST(req);
      expect(res.status).toBe(403);
    });

    it("sube el nuevo logo del negocio, actualiza la RPC y elimina el anterior", async () => {
      const oldPath = `${VALID_TENANT_ID}/tenant/old.png`;
      const newPath = `${VALID_TENANT_ID}/tenant/new.png`;
      mocks.getTenantLogo.mockResolvedValue({
        data: { id: VALID_TENANT_ID, logo_path: oldPath },
        error: null,
      });
      mocks.validateTenantLogoFile.mockResolvedValue({
        bytes: new Uint8Array([1, 2, 3]),
        mimeType: "image/png",
        extension: "png",
        width: 200,
        height: 50,
      });
      mocks.uploadTenantLogoToStorage.mockResolvedValue(newPath);
      mocks.updateTenantLogoPath.mockResolvedValue({
        data: { logo_path: newPath },
        error: null,
      });

      const formData = new FormData();
      formData.append("logo", new File(["png"], "logo.png", { type: "image/png" }));
      const req = { formData: async () => formData } as unknown as NextRequest;

      const res = await POST(req);
      expect(res.status).toBe(200);
      expect(mocks.uploadTenantLogoToStorage).toHaveBeenCalledWith(
        expect.anything(),
        VALID_TENANT_ID,
        expect.objectContaining({ mimeType: "image/png" }),
      );
      expect(mocks.updateTenantLogoPath).toHaveBeenCalledWith(expect.anything(), newPath);
      expect(mocks.removeTenantLogoFromStorage).toHaveBeenCalledWith(expect.anything(), oldPath);
    });
  });

  describe("DELETE", () => {
    it("limpia logo_path del negocio y borra el archivo de Storage", async () => {
      const oldPath = `${VALID_TENANT_ID}/tenant/old.png`;
      mocks.getTenantLogo.mockResolvedValue({
        data: { id: VALID_TENANT_ID, logo_path: oldPath },
        error: null,
      });
      mocks.updateTenantLogoPath.mockResolvedValue({
        data: { logo_path: null },
        error: null,
      });

      const res = await DELETE();
      expect(res.status).toBe(200);
      expect(mocks.updateTenantLogoPath).toHaveBeenCalledWith(expect.anything(), null);
      expect(mocks.removeTenantLogoFromStorage).toHaveBeenCalledWith(expect.anything(), oldPath);
    });
  });
});
