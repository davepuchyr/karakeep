"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export default function SidebarItem({
  name,
  logo,
  path,
  className,
  linkClassName,
  style,
  collapseButton,
  right = null,
  dropHighlight = false,
  matchSubPaths = false,
  active,
  onSelect,
  onNavigate,
  onDrop,
  onDragOver,
  onDragEnter,
  onDragLeave,
}: {
  name: string;
  logo: React.ReactNode;
  path: string;
  style?: React.CSSProperties;
  className?: string;
  linkClassName?: string;
  right?: React.ReactNode;
  collapseButton?: React.ReactNode;
  dropHighlight?: boolean;
  /** Also active on the pages under `path`, such as an import's own page. */
  matchSubPaths?: boolean;
  /** Controlled active state. When set, it wins over pathname detection. */
  active?: boolean;
  /**
   * Select without navigating. Renders a `<button>` instead of a `<Link>`;
   * the row keeps the same styling and the drop handlers below.
   */
  onSelect?: () => void;
  /**
   * Fired from the `<Link>` branch on an unmodified primary activation only
   * (left button, no meta/ctrl/shift/alt). Modified clicks open the target
   * elsewhere and must not affect the current tab (ADR-0012 D-4).
   */
  onNavigate?: () => void;
  onDrop?: React.DragEventHandler;
  onDragOver?: React.DragEventHandler;
  onDragEnter?: React.DragEventHandler;
  onDragLeave?: React.DragEventHandler;
}) {
  const currentPath = usePathname();
  const isActive =
    active ??
    (path == currentPath ||
      (matchSubPaths && currentPath.startsWith(`${path}/`)));
  return (
    <li
      className={cn(
        "relative flex justify-between rounded-lg text-sm transition-colors hover:bg-accent",
        isActive ? "bg-accent/50 text-foreground" : "text-muted-foreground",
        dropHighlight && "bg-accent ring-2 ring-primary",
        className,
      )}
      style={style}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
    >
      <div className="flex min-w-0 flex-1 items-center">
        {collapseButton}
        {onSelect ? (
          <button
            type="button"
            onClick={onSelect}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-x-2 rounded-[inherit] px-3 py-2 text-left",
              linkClassName,
            )}
          >
            {logo}
            <span title={name} className="min-w-0 truncate">
              {name}
            </span>
          </button>
        ) : (
          <Link
            href={path}
            onClick={(e) => {
              if (
                onNavigate &&
                e.button === 0 &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey
              ) {
                onNavigate();
              }
            }}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-x-2 rounded-[inherit] px-3 py-2",
              linkClassName,
            )}
          >
            {logo}
            <span title={name} className="min-w-0 truncate">
              {name}
            </span>
          </Link>
        )}
      </div>
      {right}
    </li>
  );
}
