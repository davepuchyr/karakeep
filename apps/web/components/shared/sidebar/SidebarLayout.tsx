import DashboardShell from "@/components/dashboard/shell/DashboardShell";
import Header from "@/components/dashboard/header/Header";
import DemoModeBanner from "@/components/DemoModeBanner";
import SidebarBrand from "@/components/shared/sidebar/SidebarBrand";

import serverConfig from "@karakeep/shared/config";

/**
 * Server wrapper: auth/data stay in `layout.tsx`; the single/dual arrangement
 * lives in the client `DashboardShell` (ADR-0006 §3).
 */
export default function SidebarLayout({
  children,
  mobileSidebar,
  sidebar,
  secondarySidebar,
  modal,
}: {
  children: React.ReactNode;
  mobileSidebar: React.ReactNode;
  sidebar: React.ReactNode;
  secondarySidebar?: React.ReactNode;
  modal?: React.ReactNode;
}) {
  return (
    <DashboardShell
      header={<Header />}
      compactHeader={<Header showLogo={false} />}
      sidebar={sidebar}
      secondarySidebar={secondarySidebar}
      sidebarBrand={<SidebarBrand />}
      mobileSidebar={mobileSidebar}
      modal={modal}
      demoBanner={serverConfig.demoMode ? <DemoModeBanner /> : null}
    >
      {children}
    </DashboardShell>
  );
}
