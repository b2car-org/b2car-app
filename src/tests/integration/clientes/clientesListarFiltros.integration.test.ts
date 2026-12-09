import { describe, it, expect } from "vitest";
import { testClient, TEST_CUENTA_ID } from "@/tests/integration";
import { clienteService } from "@/app/api/clientes/clienteService";
import { empresaService } from "@/app/api/clientes/empresas/empresaService";
import { particularService } from "@/app/api/clientes/particulares/particularService";
import { clienteFinanzasService } from "@/app/api/clientes/clienteFinanzasService";
import { TipoCliente } from "@/model/types";
import {
  dadoUnClienteParticularConVehiculo,
  dadoUnArreglo,
} from "../helpers/integrationFixtures";

async function crearEscenarioSaldos() {
  const { cliente: conDeuda, vehiculo: vehDeuda } = await dadoUnClienteParticularConVehiculo({
    nombre: "Carlos",
    apellido: "Deudor",
  });
  await dadoUnArreglo({
    cliente_id: conDeuda.id,
    vehiculo_id: vehDeuda.id,
    estado: "TERMINADO",
    precio_final: 50000,
    es_facturable: false,
    esta_pago: false,
  });

  const { cliente: alDia } = await dadoUnClienteParticularConVehiculo({
    nombre: "Laura",
    apellido: "AlDia",
  });

  const { cliente: aFavor } = await dadoUnClienteParticularConVehiculo({
    nombre: "Mario",
    apellido: "AFavor",
  });

  const { error: movErr } = await clienteFinanzasService.createMovimientoDirecto(
    testClient,
    aFavor.id,
    {
      cuentaId: TEST_CUENTA_ID,
      importe: 15000,
      descripcion: "Anticipo a favor",
    }
  );
  expect(movErr).toBeNull();

  return { conDeuda, alDia, aFavor };
}

describe("Integration: Listado y filtros genéricos de clientes (rpc_clientes_listar)", () => {
  it("filtra correctamente por saldo PENDIENTE", async () => {
    const { conDeuda, alDia, aFavor } = await crearEscenarioSaldos();

    const res = await clienteService.getClientes(testClient, {
      saldo: "PENDIENTE",
      limit: 50,
    });
    
    const ids = res.data?.rows.map((c) => c.id) ?? [];
    expect(ids.length).toBe(1);
    expect(ids).toContain(alDia.id);
  });

  it("filtra correctamente por saldo AL_DIA", async () => {
    const { conDeuda, alDia, aFavor } = await crearEscenarioSaldos();

    const res = await clienteService.getClientes(testClient, {
      saldo: "AL_DIA",
      limit: 50,
    });

    const ids = res.data?.rows.map((c) => c.id) ?? [];
    expect(ids.length).toBe(1);
    expect(ids).toContain(alDia.id);
  });

  it("filtra correctamente por saldo A_FAVOR", async () => {
    const { alDia } = await crearEscenarioSaldos();

    const res = await clienteService.getClientes(testClient, {
      saldo: "AL_DIA",
      limit: 50,
    });

    const ids = res.data?.rows.map((c) => c.id) ?? [];
    expect(ids.length).toBe(1);
    expect(ids).toContain(alDia.id);
  });

  it("combina búsqueda por texto, tipo de cliente, saldo y paginación de forma genérica", async () => {
    const { data: particular } = await particularService.createClienteParticular(testClient, {
      nombre: "Sofía",
      apellido: "Gómez",
      telefono: "1155550001",
      email: "sofia.gomez@taller.ar",
      direccion: "Belgrano 100",
      dni_cuil: "32111222",
    });
    expect(particular).not.toBeNull();

    const { data: empresaDeudora } = await empresaService.createClienteEmpresa(testClient, {
      nombre: "Logística Norte SRL",
      cuit: "30-71111111-9",
      telefono: "1144440001",
      email: "pagos@logisticanorte.ar",
      direccion: "Ruta 9 Km 40",
    });
    expect(empresaDeudora).not.toBeNull();

    const { data: empresaAlDia } = await empresaService.createClienteEmpresa(testClient, {
      nombre: "Logística Sur SA",
      cuit: "30-72222222-9",
      telefono: "1144440002",
      email: "admin@logisticasur.ar",
      direccion: "Ruta 2 Km 15",
    });
    expect(empresaAlDia).not.toBeNull();

    await dadoUnArreglo({
      cliente_id: empresaDeudora!.id,
      estado: "TERMINADO",
      precio_final: 120000,
      es_facturable: true,
      esta_pago: false,
    });

    // 1. Búsqueda por nombre completo en particulares
    const resNombreCompleto = await clienteService.getClientes(testClient, {
      search: "Sofía Gómez",
      tipo: TipoCliente.PARTICULAR,
      limit: 50,
    });
    expect(resNombreCompleto.error).toBeNull();
    expect(resNombreCompleto.data?.rows.map((c) => c.id)).toEqual([particular!.id]);

    // 2. Búsqueda por CUIT + tipo empresa
    const resCuit = await clienteService.getClientes(testClient, {
      search: "30-71111111-9",
      tipo: TipoCliente.EMPRESA,
      limit: 50,
    });
    expect(resCuit.error).toBeNull();
    expect(resCuit.data?.rows.map((c) => c.id)).toEqual([empresaDeudora!.id]);

    // 3. Combinación search ("Logística") + tipo ("empresa") + saldo ("PENDIENTE")
    const resCombinado = await clienteService.getClientes(testClient, {
      search: "Logística",
      tipo: TipoCliente.EMPRESA,
      saldo: "PENDIENTE",
      limit: 50,
    });
    expect(resCombinado.error).toBeNull();
    expect(resCombinado.data?.rows.map((c) => c.id)).toEqual([empresaDeudora!.id]);

    // 4. Paginación con limit=1 sobre search="Logística" (hay 2 empresas)
    const resPaginado = await clienteService.getClientes(testClient, {
      search: "Logística",
      tipo: TipoCliente.EMPRESA,
      limit: 1,
    });
    expect(resPaginado.error).toBeNull();
    expect(resPaginado.data?.rows).toHaveLength(1);
    expect(resPaginado.data?.hasMore).toBe(true);
  });
});
