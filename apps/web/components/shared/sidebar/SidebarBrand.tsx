import Link from "next/link";
import KarakeepLogo from "@/components/KarakeepIcon";

/**
 * The logo row stacked on top of each rail in dual mode. It mirrors the
 * header's logo block exactly: 16px `ps-4` + 224px (`w-56`) = 240px (`w-60`),
 * and 16px + 272px (`xl:w-[17rem]`) = 288px (`xl:w-72`). No hooks, so it stays
 * server-renderable.
 */
export default function SidebarBrand() {
  return (
    <div className="flex h-16 w-60 flex-none items-center ps-4 xl:w-72">
      <Link href="/dashboard/bookmarks" className="w-56 xl:w-[17rem]">
        <KarakeepLogo height={38} />
      </Link>
    </div>
  );
}
