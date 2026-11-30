import { logger } from "@/lib/logger";
import { Permission } from "@/lib/permissions";
import { requirePermission } from "@/lib/requirePermission";
import { createClient } from "@/supabase/server";
import type { ProductoCatalogoCompra, ProductoCompraPreparado, ProductoCompraResponse } from "./contracts";
import { parsePrepararProductoCompra, productoCompraService } from "./productoCompraService";

export async function GET(req: Request) {
  const supabase = await createClient();
  const authError = await requirePermission(Permission.ProductosView, supabase);
  if (authError) return authError;
  const query = new URL(req.url).searchParams.get("search")?.trim().slice(0, 120);
  if (!query) return Response.json({ data: [], error: null });

  const { data, error } = await productoCompraService.buscar(supabase, query);
  if (error) logger.error("Error buscando productos para la compra", error);
  return Response.json(
    { data, error: error ? "No se pudo buscar en el catálogo." : null } satisfies ProductoCompraResponse<ProductoCatalogoCompra[]>,
    { status: error ? 500 : 200 },
  );
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const authError = await requirePermission(Permission.OperacionesEdit, supabase);
  if (authError) return authError;

  const input = parsePrepararProductoCompra(await req.json().catch(() => null));
  if (!input) return Response.json({ data: null, error: "Revisá los datos del producto, proveedor y taller." }, { status: 400 });

  const { data, error } = await productoCompraService.preparar(supabase, input);
  if (data && !error) return Response.json({ data, error: null } satisfies ProductoCompraResponse<ProductoCompraPreparado>);
  switch (error?.code) {
    case "42501":
      return Response.json({ data: null, error: "No tenés permiso para preparar este producto, vincularlo o configurarlo en el taller." }, { status: 403 });
    case "23505":
      return Response.json({ data: null, error: "Ya existe un producto con ese código interno.", code: "CODIGO_DUPLICADO" }, { status: 409 });
    case "P0002":
      return Response.json({ data: null, error: "El producto, proveedor o taller ya no está disponible." }, { status: 404 });
    case "22023":
      return Response.json({ data: null, error: "Revisá los datos del producto." }, { status: 400 });
    default:
      logger.error("Error preparando un producto para la compra", error);
      return Response.json({ data: null, error: "No se pudo preparar el producto. Volvé a intentar." }, { status: 500 });
  }
}
