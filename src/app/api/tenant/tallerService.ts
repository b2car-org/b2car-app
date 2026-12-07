import {
  GetTalleresResponse,
  UpdateTallerPatch,
  UpdateTallerResponse,
} from "@/clients/tenantClient";
import { Taller } from "@/model/types";
import { SupabaseClient } from "@supabase/supabase-js";

const TALLER_COLUMNS =
  "id, nombre, ubicacion, valor_hora, whatsapp, instagram, facebook, arreglos_numero_orden_inicial";

export const tallerService = {
  async getTalleres(supabase: SupabaseClient): Promise<GetTalleresResponse> {
    const { data, error } = await supabase
      .from("talleres")
      .select(TALLER_COLUMNS);
    if (error) {
      return { data: null, error: error.message };
    }

    const talleres = (data ?? []) as Taller[];
    if (talleres.length === 0) {
      return { data: talleres, error: null };
    }

    const ultimos = await Promise.all(
      talleres.map(async (taller) => {
        const { data: ultimoRow, error: ultimoError } = await supabase
          .from("arreglos")
          .select("numero_orden")
          .eq("taller_id", taller.id)
          .order("numero_orden", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (ultimoError) {
          return null;
        }
        return ultimoRow && typeof ultimoRow.numero_orden === "number"
          ? ultimoRow.numero_orden
          : null;
      }),
    );

    return {
      data: talleres.map((taller, index) => ({
        ...taller,
        arreglos_ultimo_numero_orden: ultimos[index] ?? null,
      })),
      error: null,
    };
  },

  async updateTaller(
    supabase: SupabaseClient,
    tallerId: string,
    patch: UpdateTallerPatch,
  ): Promise<UpdateTallerResponse & { code?: string | null }> {
    const { data, error } = await supabase
      .from("talleres")
      .update(patch)
      .eq("id", tallerId)
      .select(TALLER_COLUMNS)
      .single();

    if (error) {
      return { data: null, error: error.message, code: error.code ?? null };
    }
    return { data: data as Taller, error: null };
  },
};

/**
 * Alias de compatibilidad hacia tallerService.
 */
export const tenantService = tallerService;
