import { Taller } from "@/model/types";

export interface GetTalleresResponse {
  data: Taller[] | null;
  error: string | null;
}

export interface GetTenantResponse {
  data: { id: string; logo_path: string | null } | null;
  error: string | null;
}

export type UpdateTallerPatch = Partial<
  Pick<
    Taller,
    | "nombre"
    | "ubicacion"
    | "valor_hora"
    | "whatsapp"
    | "instagram"
    | "facebook"
    | "arreglos_numero_orden_inicial"
  >
>;

export interface UpdateTallerResponse {
  data: Taller | null;
  error: string | null;
}

export interface UpdateTenantLogoResponse {
  data: { logo_path: string | null } | null;
  error: string | null;
}

export const tenantClient = {
  async getTenant(): Promise<GetTenantResponse> {
    try {
      const res = await fetch(`/api/tenant`);
      const body: GetTenantResponse = await res.json();
      if (!res.ok) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return {
        data: body.data,
        error: null,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error cargando datos del negocio";
      return { data: null, error: message };
    }
  },

  async getAll(): Promise<GetTalleresResponse> {
    try {
      const res = await fetch(`/api/tenant/taller`);
      const body: GetTalleresResponse = await res.json();
      if (!res.ok) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return {
        data: body.data,
        error: null,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error cargando talleres";
      return { data: null, error: message };
    }
  },

  async updateTaller(id: string, patch: UpdateTallerPatch): Promise<UpdateTallerResponse> {
    try {
      const res = await fetch(`/api/tenant/taller/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const body: UpdateTallerResponse = await res.json();
      if (!res.ok) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return {
        data: body.data,
        error: null,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error al actualizar taller";
      return { data: null, error: message };
    }
  },

  async uploadTenantLogo(file: File): Promise<UpdateTenantLogoResponse> {
    try {
      const formData = new FormData();
      formData.append("logo", file);
      const res = await fetch(`/api/tenant/logo`, {
        method: "POST",
        body: formData,
      });
      const body: UpdateTenantLogoResponse = await res.json();
      if (!res.ok) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return {
        data: body.data,
        error: null,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error al subir el logo del negocio";
      return { data: null, error: message };
    }
  },

  async deleteTenantLogo(): Promise<UpdateTenantLogoResponse> {
    try {
      const res = await fetch(`/api/tenant/logo`, {
        method: "DELETE",
      });
      const body: UpdateTenantLogoResponse = await res.json();
      if (!res.ok) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return {
        data: body.data,
        error: null,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error al eliminar el logo del negocio";
      return { data: null, error: message };
    }
  },
};
