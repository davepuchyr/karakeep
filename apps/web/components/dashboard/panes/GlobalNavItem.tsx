"use client";

import SidebarItem from "@/components/shared/sidebar/SidebarItem";
import { usePanesStore } from "@/lib/store/usePanesStore";

/**
 * A top-level nav row that ends dual mode before the route change (ADR-0012).
 * `Sidebar` is a server component, so the store hook lives here instead.
 */
export default function GlobalNavItem({
  name,
  logo,
  path,
}: {
  name: string;
  logo: React.ReactNode;
  path: string;
}) {
  const exitDual = usePanesStore((state) => state.exitDual);

  return (
    <SidebarItem name={name} logo={logo} path={path} onNavigate={exitDual} />
  );
}
