"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Bell, FileText, Menu, Plus, Search, User } from "@keyline-icons/react";
import { cn } from "cn";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { sidebarItems } from "@/navigation/sidebar/sidebar-items";

import { Face, focusRing, popup } from "../page-chrome";
import { NOTIFICATIONS, whoOf } from "./notifications-data";
import { useShell } from "./shell-context";

const headerButton = cn(
  "relative grid size-9 place-items-center rounded-lg border border-border/70 bg-card transition-[background-color,scale] duration-150 ease-out hover:bg-muted active:scale-[0.94] aria-expanded:bg-muted motion-reduce:transition-none [&_svg]:size-4",
  focusRing,
);

const PAGES = sidebarItems.flatMap((section) => section.items);

/** "Tasks / List" from the path: the sidebar page, then the sub-view when there is one. */
function useCrumbs() {
  const pathname = usePathname();
  const page = PAGES.find((p) => pathname === p.url || pathname.startsWith(`${p.url}/`));
  const rest = page ? pathname.slice(page.url.length).split("/").filter(Boolean) : [];
  return {
    page,
    atRoot: page?.url === "/",
    sub: rest[0] ? rest[0][0].toUpperCase() + rest[0].slice(1) : null,
  };
}

const NEW = [
  { label: "New brief", href: "/dashboard/briefs?new=1", icon: FileText },
  { label: "Search token", href: "/dashboard/search", icon: Search },
  { label: "Add wallet", href: "/dashboard/watchlist", icon: User },
] as const;

function Notifications() {
  const { notificationsOpen, setNotificationsOpen, unread, markRead, markAllRead } = useShell();
  return (
    <Popover open={notificationsOpen} onOpenChange={setNotificationsOpen}>
      <PopoverTrigger
        aria-label={unread.size ? `Notifications, ${unread.size} unread` : "Notifications"}
        className={headerButton}
      >
        <Bell aria-hidden="true" />
        {unread.size ? (
          <span className="absolute end-2 top-2 size-1.5 rounded-full bg-destructive" aria-hidden="true" />
        ) : null}
      </PopoverTrigger>
      <PopoverContent align="end" className={cn("w-[22rem] gap-0 rounded-xl p-0 ring-1 ring-foreground/[0.08]", popup)}>
        <div className="flex items-center justify-between border-border/70 border-b px-3.5 py-2.5">
          <span className="font-medium text-[13px]">Notifications</span>
          <button
            type="button"
            onClick={markAllRead}
            disabled={!unread.size}
            className={cn(
              "rounded-md px-1.5 py-0.5 text-[12px] text-muted-foreground transition-colors duration-150 hover:text-foreground disabled:opacity-50",
              focusRing,
            )}
          >
            Mark all read
          </button>
        </div>
        <ul className="max-h-96 overflow-y-auto p-1.5">
          {NOTIFICATIONS.map((n) => {
            const who = whoOf(n.who);
            const isUnread = unread.has(n.id);
            return (
              <li key={n.id}>
                <Link
                  href={n.href}
                  onClick={() => {
                    markRead(n.id);
                    setNotificationsOpen(false);
                  }}
                  className={cn(
                    "flex gap-2.5 rounded-lg px-2 py-2 text-[12.5px] leading-[18px] transition-colors duration-150 hover:bg-foreground/[0.04]",
                    focusRing,
                  )}
                >
                  <Face person={who} className="size-6" />
                  <p className="min-w-0 flex-1 text-muted-foreground">
                    <span className="font-medium text-foreground">{who.name}</span> {n.what}{" "}
                    <span className="text-foreground">{n.subject}</span>
                    {n.to ? <> to {n.to}</> : null}
                    <span className="block text-[11.5px] text-muted-foreground/80">{n.when}</span>
                  </p>
                  {isUnread ? (
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-tone-blue-solid">
                      <span className="sr-only">Unread</span>
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/** Top bar (Task Board shell): breadcrumb, who's here, notifications and the primary action. */
export function TopBar() {
  const { setNavOpen } = useShell();
  const { page, atRoot, sub } = useCrumbs();

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 px-4 sm:px-4.5 lg:h-18">
      <button
        type="button"
        aria-label="Open navigation"
        onClick={() => setNavOpen(true)}
        className={cn(headerButton, "lg:hidden")}
      >
        <Menu aria-hidden="true" />
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex items-center gap-1.5 text-[13px]">
          <li className="hidden sm:block">
            <Link
              href="/"
              className={cn(
                "rounded-sm text-muted-foreground transition-colors duration-150 hover:text-foreground",
                focusRing,
              )}
            >
              CoinDayTime
            </Link>
          </li>
          {page && !atRoot ? (
            <>
              <li aria-hidden="true" className="hidden text-muted-foreground sm:block">
                /
              </li>
              {sub ? (
                <>
                  <li>
                    <Link
                      href={page.url}
                      className={cn(
                        "rounded-sm text-muted-foreground transition-colors duration-150 hover:text-foreground",
                        focusRing,
                      )}
                    >
                      {page.title}
                    </Link>
                  </li>
                  <li aria-hidden="true" className="text-muted-foreground">
                    /
                  </li>
                  <li aria-current="page" className="truncate font-medium">
                    {sub}
                  </li>
                </>
              ) : (
                <li aria-current="page" className="truncate font-medium">
                  {page.title}
                </li>
              )}
            </>
          ) : null}
        </ol>
      </nav>

      <div className="ms-auto flex items-center gap-2">
        <Notifications />

        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn(
              "ms-1 inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-3.5 font-medium text-[13px] text-background transition-[opacity,scale] duration-150 hover:opacity-90 active:scale-[0.97] motion-reduce:transition-none",
              focusRing,
              "focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            )}
          >
            <Plus className="size-4" aria-hidden="true" />
            New
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {NEW.map((item) => (
              <DropdownMenuItem key={item.href} render={<Link href={item.href} />} className="gap-2.5 text-[13px]">
                <item.icon aria-hidden="true" />
                {item.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
