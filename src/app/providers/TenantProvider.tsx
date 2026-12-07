"use client";

import {
  tenantClient,
  type UpdateTallerPatch,
  type UpdateTallerResponse,
  type UpdateTenantLogoResponse,
} from "@/clients/tenantClient";
import {
  canAccessPathWithPermissions,
  type PermissionValue,
} from "@/lib/permissions";
import { getTenantLogoUrl } from "@/lib/tenantLogo";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Taller } from "@/model/types";

export type TenantContextValue = {
  loading: boolean;
  tenantName: string;
  tenantLogoPath: string | null;
  tenantLogoUrl: string | null;
  talleres: Taller[];
  tallerSeleccionadoId: string;
  setTallerSeleccionadoId: (id: string) => void;
  refreshTalleres: () => Promise<Taller[]>;
  updateTaller: (id: string, patch: UpdateTallerPatch) => Promise<UpdateTallerResponse>;
  uploadTenantLogo: (file: File) => Promise<UpdateTenantLogoResponse>;
  deleteTenantLogo: () => Promise<UpdateTenantLogoResponse>;
  hasPermission: (permission: PermissionValue) => boolean;
  canAccessPath: (pathname: string) => boolean;
};

export const TenantContext = createContext<TenantContextValue | null>(null);

export type TenantProviderProps = {
  children: React.ReactNode;
  initialPermissions?: PermissionValue[];
  initialTenantName?: string;
  initialTenantLogoPath?: string | null;
};

export function TenantProvider({
  children,
  initialPermissions = [],
  initialTenantName = "",
  initialTenantLogoPath,
}: TenantProviderProps) {
  const [tenantName] = useState(initialTenantName);
  const [tenantLogoPath, setTenantLogoPath] = useState<string | null>(initialTenantLogoPath ?? null);
  const [talleres, setTalleres] = useState<Taller[]>([]);
  const [loading, setLoading] = useState(false);
  const [tallerSeleccionadoId, setTallerSeleccionadoId] = useState<string>("");
  const [permissions] = useState<Set<PermissionValue>>(
    () => new Set(initialPermissions),
  );

  const tenantLogoUrl = useMemo(() => getTenantLogoUrl(tenantLogoPath), [tenantLogoPath]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await tenantClient.getAll();
      if (error) throw new Error(error);
      const list = data ?? [];
      setTalleres(list);
      setTallerSeleccionadoId((prev) => prev || (list[0]?.id ?? ""));
      return list;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (initialTenantLogoPath !== undefined || typeof tenantClient.getTenant !== "function") {
      return;
    }
    let active = true;
    void tenantClient.getTenant().then((res) => {
      if (active && !res.error && res.data) {
        setTenantLogoPath(res.data.logo_path ?? null);
      }
    });
    return () => {
      active = false;
    };
  }, [initialTenantLogoPath]);

  const hasPermission = useCallback(
    (permission: PermissionValue): boolean => permissions.has(permission),
    [permissions],
  );

  const canAccessPath = useCallback(
    (pathname: string): boolean => canAccessPathWithPermissions(pathname, hasPermission),
    [hasPermission],
  );

  const updateTaller = useCallback(
    async (id: string, patch: UpdateTallerPatch): Promise<UpdateTallerResponse> => {
      const res = await tenantClient.updateTaller(id, patch);
      if (!res.error) {
        await fetchAll();
      }
      return res;
    },
    [fetchAll]
  );

  const uploadTenantLogo = useCallback(
    async (file: File): Promise<UpdateTenantLogoResponse> => {
      const res = await tenantClient.uploadTenantLogo(file);
      if (!res.error && res.data) {
        setTenantLogoPath(res.data.logo_path ?? null);
      }
      return res;
    },
    []
  );

  const deleteTenantLogo = useCallback(
    async (): Promise<UpdateTenantLogoResponse> => {
      const res = await tenantClient.deleteTenantLogo();
      if (!res.error) {
        setTenantLogoPath(null);
      }
      return res;
    },
    []
  );

  const value = useMemo(
    () => ({
      loading,
      tenantName,
      tenantLogoPath,
      tenantLogoUrl,
      talleres,
      tallerSeleccionadoId,
      setTallerSeleccionadoId,
      refreshTalleres: fetchAll,
      updateTaller,
      uploadTenantLogo,
      deleteTenantLogo,
      hasPermission,
      canAccessPath,
    }),
    [loading, tenantName, tenantLogoPath, tenantLogoUrl, talleres, tallerSeleccionadoId, fetchAll, updateTaller, uploadTenantLogo, deleteTenantLogo, hasPermission, canAccessPath],
  );

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant(): TenantContextValue {
  const ctx = useContext(TenantContext);
  if (!ctx) {
    throw new Error("useTenant debe usarse dentro de TenantProvider");
  }
  return ctx;
}
