"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, FileText, IdCard, ReceiptText, Tags } from "lucide-react";
import { css } from "@emotion/react";
import ScreenHeader from "@/app/components/ui/ScreenHeader";
import { tabNavStyles } from "@/app/components/ui/tabNavStyles";
import { useTenant } from "@/app/providers/TenantProvider";
import { Permission } from "@/lib/permissions";
import { ROUTES } from "@/routing/routes";

type ConfigurationTab = {
  label: string;
  href: string;
  permissions: readonly (typeof Permission)[keyof typeof Permission][];
  icon: React.ReactNode;
};

export default function ConfiguracionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const { hasPermission } = useTenant();

  const tabs: ConfigurationTab[] = [
    {
      label: "Taller",
      href: ROUTES.configuracionTaller,
      permissions: [Permission.TallerView],
      icon: <Building2 size={18} aria-hidden="true" />,
    },
    {
      label: "Empleados",
      href: ROUTES.configuracionEmpleados,
      permissions: [Permission.EmpleadosView],
      icon: <IdCard size={18} aria-hidden="true" />,
    },
    {
      label: "Categorías",
      href: ROUTES.configuracionCategoriasArreglo,
      permissions: [Permission.TallerView],
      icon: <Tags size={18} aria-hidden="true" />,
    },
    {
      label: "Facturación",
      href: ROUTES.configuracionFacturacion,
      permissions: [Permission.ConfiguracionView, Permission.FacturasView],
      icon: <ReceiptText size={18} aria-hidden="true" />,
    },
    {
      label: "Remitos",
      href: ROUTES.configuracionRemitos,
      permissions: [Permission.ConfiguracionView, Permission.FacturasView],
      icon: <FileText size={18} aria-hidden="true" />,
    },
  ];

  const visibleTabs = tabs.filter((tab) => tab.permissions.every(hasPermission));

  return (
    <div css={styles.root}>
      <ScreenHeader title="Configuración" breadcrumbs={["Administración"]} />
      <nav css={[tabNavStyles.list, styles.tabs]} aria-label="Secciones de configuración">
        {visibleTabs.map((tab) => {
          const isActive = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={isActive ? "page" : undefined}
              css={[tabNavStyles.item, tabNavStyles.link, isActive && tabNavStyles.active]}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
      <main>{children}</main>
    </div>
  );
}

const styles = {
  root: css({
    display: "flex",
    flexDirection: "column",
    gap: 16,
  }),
  tabs: css({ marginBottom: 4 }),
};
