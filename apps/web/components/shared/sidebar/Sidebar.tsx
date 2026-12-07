import { Fragment } from "react";
import { useTranslation } from "@/lib/i18n/server";
import { TFunction } from "i18next";

import serverConfig from "@karakeep/shared/config";

import SidebarItem from "./SidebarItem";
import SidebarVersion from "./SidebarVersion";
import { TSidebarItem } from "./TSidebarItem";

export default async function Sidebar({
  items,
  extraSections,
  navInsertAfter,
}: {
  items: (t: TFunction) => TSidebarItem[];
  extraSections?: React.ReactNode;
  /** Rendered immediately after the entry whose `path` matches, as a sibling <li>. */
  navInsertAfter?: { path: string; item: React.ReactNode };
}) {
  // oxlint-disable-next-line rules-of-hooks
  const { t } = await useTranslation();

  return (
    <aside className="flex h-[calc(100vh-64px)] w-60 flex-col gap-5 p-4 xl:w-72">
      <div>
        <ul className="space-y-2 text-sm">
          {items(t).map((item) => (
            <Fragment key={item.name}>
              <SidebarItem logo={item.icon} name={item.name} path={item.path} />
              {navInsertAfter?.path === item.path ? navInsertAfter.item : null}
            </Fragment>
          ))}
        </ul>
      </div>
      {extraSections}
      <SidebarVersion
        serverVersion={serverConfig.serverVersion}
        changeLogVersion={serverConfig.changelogVersion}
      />
    </aside>
  );
}
