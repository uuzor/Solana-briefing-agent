"use client";

import { type ReactElement, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import {
  Bell,
  ChevronDown,
  ChevronUp,
  Command,
  LogOut,
  Moon,
  MoreHorizontal,
  PanelLeft,
  Plus,
  Search,
  Sun,
  X,
} from "@keyline-icons/react";
import { cn } from "cn";

import { PaneloMark } from "@/components/panelo-mark";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ME } from "@/data/crm";
import { useSetting } from "@/lib/preferences/store";
import {
  ACCOUNT_TONES,
  type Account,
  type AccountTone,
  accountUrl,
  myTasks,
  type NavIcon,
  overview,
  accounts as seedAccounts,
  type WorkspaceItem,
  workspaceNav,
} from "@/navigation/sidebar/sidebar-items";

import { searchIndex } from "../header/search-data";
import { Face, focusRing, Hint } from "../page-chrome";
import { type CommandAction, CommandMenu } from "./command-menu";
import { useShell } from "./shell-context";

/*
 * App sidebar (Panelo Pro "App Sidebar"): an icon rail for the app's spaces beside a panel
 * for the workspace — workspace switcher, command, quick rows, folding workspace sections
 * with sub-views, key accounts as tone tiles, and an upgrade card. The panel folds to icons
 * with its button or "["; the choice is remembered. Phones get the panel in a drawer.
 */

const TILE: Record<AccountTone, string> = {
  blue: "bg-tone-blue-solid",
  violet: "bg-tone-violet-solid",
  green: "bg-tone-green-solid",
  cyan: "bg-tone-cyan-solid",
  orange: "bg-tone-orange-solid",
};

const iconButton =
  "grid size-9 shrink-0 cursor-pointer place-items-center rounded-[9px] text-foreground/70 transition-[background-color,color,scale] duration-150 ease-out hover:bg-foreground/[0.06] hover:text-foreground active:scale-[0.94] motion-reduce:transition-none [&_svg]:size-[18px]";
const row =
  "flex h-[30px] w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-[8px] px-2 text-[13.5px] text-foreground/75 transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground";
const rowActive = "bg-foreground/[0.05] font-medium text-foreground";
const trailing =
  "relative grid size-5 shrink-0 cursor-pointer place-items-center rounded-[5px] text-muted-foreground/70 transition-[background-color,color,scale] duration-150 ease-out before:absolute before:-inset-1.5 hover:bg-foreground/[0.06] hover:text-foreground active:scale-[0.9] motion-reduce:transition-none [&_svg]:size-3.5";
const count = "text-[11.5px] text-muted-foreground/70 tabular-nums underline decoration-dotted underline-offset-[3px]";

/** Sidebar tooltips: "Label · shortcut" puts the shortcut (or count) in a keycap. */
function Tip({ label, children }: { readonly label: string; readonly children: ReactElement }) {
  const [text, shortcut] = label.split(" · ");
  return (
    <Hint label={text} shortcut={shortcut}>
      {children}
    </Hint>
  );
}

/** Where the user is: the path, plus the query for sub-views like `?stage=lead`. */
function useLocation(search: string) {
  const pathname = usePathname();
  return useMemo(() => {
    const params = new URLSearchParams(search);
    const isPage = (url: string) => {
      const path = url.split("?")[0];
      return pathname === path || pathname.startsWith(`${path}/`);
    };
    /** A sub-view is current when its path matches exactly and all its query pairs are present. */
    const isView = (url: string) => {
      const [path, query = ""] = url.split("?");
      if (pathname !== path) return false;
      const wanted = new URLSearchParams(query);
      if (![...wanted].length) return [...params].length === 0;
      return [...wanted].every(([k, v]) => params.get(k) === v);
    };
    return { pathname, params, isPage, isView };
  }, [pathname, search]);
}

/* ------------------------------------------------------------------ rows */

function NavRow({
  href,
  label,
  icon: Icon,
  active,
  collapsed,
  end,
  onNavigate,
}: {
  readonly href: string;
  readonly label: string;
  readonly icon: NavIcon;
  readonly active: boolean;
  readonly collapsed: boolean;
  readonly end?: ReactNode;
  readonly onNavigate?: () => void;
}) {
  if (collapsed) {
    return (
      <li>
        <Tip label={label}>
          <Link
            href={href}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              iconButton,
              "size-8 [&_svg]:size-4",
              active && "bg-foreground/[0.07] text-foreground",
              focusRing,
            )}
          >
            <Icon aria-hidden="true" />
          </Link>
        </Tip>
      </li>
    );
  }
  return (
    <li>
      <div className="relative flex items-center">
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          onClick={onNavigate}
          className={cn(row, end ? "pe-14" : null, active && rowActive, focusRing)}
        >
          <Icon className="size-4 shrink-0 opacity-80" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </Link>
        {end ? <span className="absolute end-2 flex items-center gap-1">{end}</span> : null}
      </div>
    </li>
  );
}

function WorkspaceRow({
  item,
  collapsed,
  open,
  onToggle,
  isPage,
  isView,
  onNavigate,
}: {
  readonly item: WorkspaceItem;
  readonly collapsed: boolean;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly isPage: (url: string) => boolean;
  readonly isView: (url: string) => boolean;
  readonly onNavigate?: () => void;
}) {
  const active = isPage(item.url);
  const end = (
    <>
      {item.count ? <span className={count}>{item.count}</span> : null}
      {item.create ? (
        <Link
          href={item.create}
          aria-label={`New in ${item.title}`}
          onClick={onNavigate}
          className={cn(trailing, focusRing)}
        >
          <Plus aria-hidden="true" />
        </Link>
      ) : null}
      {item.children ? (
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? `Fold ${item.title}` : `Unfold ${item.title}`}
          onClick={onToggle}
          className={cn(trailing, focusRing)}
        >
          <ChevronDown
            className={cn("transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      ) : null}
    </>
  );

  if (collapsed) {
    return (
      <NavRow href={item.url} label={item.title} icon={item.icon} active={active} collapsed onNavigate={onNavigate} />
    );
  }
  return (
    <>
      <NavRow
        href={item.url}
        label={item.title}
        icon={item.icon}
        active={active && !(item.children && open)}
        collapsed={false}
        end={end}
        onNavigate={onNavigate}
      />
      {item.children && open ? (
        <li>
          <ul className="mt-0.5 flex flex-col gap-0.5">
            {item.children.map((child) => {
              const on = isView(child.url);
              return (
                <li key={child.id}>
                  <Link
                    href={child.url}
                    aria-current={on ? "page" : undefined}
                    onClick={onNavigate}
                    className={cn(
                      row,
                      "h-7 ps-[34px] text-foreground/60",
                      on && "bg-foreground/[0.05] text-foreground",
                      focusRing,
                    )}
                  >
                    <span className="flex-1 truncate text-start">{child.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </li>
      ) : null}
    </>
  );
}

function Divider({ collapsed }: { readonly collapsed: boolean }) {
  return (
    <div aria-hidden="true" className={cn("my-3 h-px shrink-0 bg-border/70", collapsed ? "mx-auto w-8" : "w-full")} />
  );
}

function Section({
  id,
  title,
  open,
  onToggle,
  menu,
  onAdd,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly menu: [string, () => void][];
  readonly onAdd: () => void;
  readonly children: ReactNode;
}) {
  return (
    <section aria-labelledby={`sb-${id}`} className="px-3">
      <div className="flex h-7 items-center justify-between ps-1 pe-1">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className={cn(
            "flex items-center gap-1.5 rounded-sm font-medium text-[11px] text-muted-foreground/80 uppercase tracking-[0.06em] transition-colors duration-150 hover:text-foreground",
            focusRing,
          )}
        >
          <ChevronDown
            className={cn(
              "size-3 transition-transform duration-200 motion-reduce:transition-none",
              !open && "-rotate-90",
            )}
            aria-hidden="true"
          />
          <span id={`sb-${id}`}>{title}</span>
        </button>
        <span className="flex items-center gap-0.5">
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`${title} options`}
              className={cn(trailing, "aria-expanded:bg-foreground/[0.06]", focusRing)}
            >
              <MoreHorizontal aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {menu.map(([label, run]) => (
                <DropdownMenuItem key={label} onClick={run} className="text-[13px]">
                  {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <button type="button" aria-label={`Add to ${title}`} onClick={onAdd} className={cn(trailing, focusRing)}>
            <Plus aria-hidden="true" />
          </button>
        </span>
      </div>
      {open ? <ul className="mt-1 flex flex-col gap-1">{children}</ul> : null}
    </section>
  );
}

function AccountTile({ account, size = "size-5" }: { readonly account: Account; readonly size?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("grid shrink-0 place-items-center rounded-[5px] text-white", TILE[account.tone], size)}
    >
      <account.icon className="size-3" />
    </span>
  );
}

function AccountsSection({
  list,
  setList,
  collapsed,
  open,
  toggle,
  setOpen,
  params,
  pathname,
  onNavigate,
}: {
  readonly list: Account[];
  readonly setList: (update: (list: Account[]) => Account[]) => void;
  readonly collapsed: boolean;
  readonly open: ReadonlySet<string>;
  readonly toggle: (id: string) => void;
  readonly setOpen: (update: (open: Set<string>) => Set<string>) => void;
  readonly params: URLSearchParams;
  readonly pathname: string;
  readonly onNavigate?: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (adding) input.current?.focus();
  }, [adding]);
  const isOn = (id: string) => pathname === "/dashboard/search" && params.get("q") === id;

  if (collapsed) {
    return (
      <ul className="flex flex-col items-center gap-1">
        {list.map((a) => (
          <li key={a.id}>
            <Tip label={a.name}>
              <Link
                href={accountUrl(a.id)}
                aria-label={a.name}
                aria-current={isOn(a.id) ? "page" : undefined}
                onClick={onNavigate}
                className={cn(iconButton, "size-8", isOn(a.id) && "bg-foreground/[0.07]", focusRing)}
              >
                <AccountTile account={a} />
              </Link>
            </Tip>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Section
      id="accounts"
      title="Tracked tokens"
      open={open.has("accounts")}
      onToggle={() => toggle("accounts")}
      menu={[
        ["Sort A–Z", () => setList((l) => [...l].sort((a, b) => a.name.localeCompare(b.name)))],
        ["Fold all accounts", () => setOpen((o) => new Set([...o].filter((x) => !list.some((a) => a.id === x))))],
      ]}
      onAdd={() => {
        if (!open.has("accounts")) toggle("accounts");
        setAdding(true);
      }}
    >
      {list.map((a) => {
        const unfolded = open.has(a.id);
        return (
          <li key={a.id}>
            <div className="relative flex items-center">
              <Link
                href={accountUrl(a.id)}
                aria-current={isOn(a.id) ? "page" : undefined}
                onClick={onNavigate}
                className={cn(row, "pe-8 font-medium text-foreground/80", isOn(a.id) && rowActive, focusRing)}
              >
                <AccountTile account={a} />
                <span className="truncate">{a.name}</span>
              </Link>
              {a.deals.length ? (
                <button
                  type="button"
                  aria-expanded={unfolded}
                  aria-label={unfolded ? `Fold ${a.name}` : `Unfold ${a.name}`}
                  onClick={() => toggle(a.id)}
                  className={cn(
                    trailing,
                    "absolute end-2",
                    unfolded && "bg-foreground/[0.06] text-foreground/70",
                    focusRing,
                  )}
                >
                  {unfolded ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
                </button>
              ) : null}
            </div>
            {unfolded && a.deals.length ? (
              <ul className="mt-0.5 flex flex-col gap-0.5">
                {a.deals.map((d) => (
                  <li key={d.name}>
                    <Link
                      href={accountUrl(a.id)}
                      onClick={onNavigate}
                      className={cn(row, "h-7 ps-[34px] text-foreground/60", focusRing)}
                    >
                      <span className="flex-1 truncate text-start">{d.name}</span>
                      <span className={count}>{d.value}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
      {adding ? (
        <li>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = name.trim();
              if (trimmed) {
                const id = `${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${list.length}`;
                setList((l) => [
                  ...l,
                  {
                    id,
                    name: trimmed,
                    icon: seedAccounts[l.length % seedAccounts.length].icon,
                    tone: ACCOUNT_TONES[l.length % ACCOUNT_TONES.length],
                    deals: [],
                  },
                ]);
              }
              setName("");
              setAdding(false);
            }}
          >
            <input
              ref={input}
              value={name}
              onChange={(e) => setName(e.currentTarget.value)}
              onBlur={() => {
                setAdding(false);
                setName("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setAdding(false);
                  setName("");
                }
              }}
              placeholder="Account name, then Enter"
              aria-label="New account name"
              className="h-[30px] w-full rounded-[8px] bg-foreground/[0.03] px-2 text-base outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring md:text-[13.5px]"
            />
          </form>
        </li>
      ) : null}
    </Section>
  );
}

/** The sidebar footer: a quiet, product-native prompt to use the paid brief. */
function LaunchCard() {
  return (
    <div className="shrink-0 border-border/70 border-t p-3">
      <div className="rounded-[10px] bg-foreground/[0.035] p-3 ring-1 ring-border/70">
        <div className="flex items-center gap-1.5 font-medium text-[12px]">
          <PaneloMark className="size-3" />
          CoinDayTime Pro
        </div>
        <p className="mt-1 text-[11.5px] leading-4 text-muted-foreground">
          Session analytics, saved strategies, and cited cards.
        </p>
        <Link
          href="/dashboard/chat"
          className={cn(
            "mt-2.5 flex h-8 w-full items-center justify-center gap-1.5 rounded-[8px] bg-foreground font-medium text-[12.5px] text-background transition-[opacity,scale] duration-150 hover:opacity-90 active:scale-[0.97] motion-reduce:transition-none",
            focusRing,
          )}
        >
          Open CoinDayTime
        </Link>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ panel */

function Panel({
  search,
  collapsed,
  onNavigate,
  onClose,
  list,
  setList,
}: {
  readonly search: string;
  readonly collapsed: boolean;
  readonly onNavigate?: () => void;
  readonly onClose?: () => void;
  readonly list: Account[];
  readonly setList: (update: (list: Account[]) => Account[]) => void;
}) {
  const { togglePanel, setCommandOpen, setNotificationsOpen, unread } = useShell();
  const { pathname, params, isPage, isView } = useLocation(search);
  const [open, setOpen] = useState<Set<string>>(() => new Set(["workspace", "accounts", "bonk"]));
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Arriving on a page with sub-views unfolds it, so the sidebar always shows where you are.
  useEffect(() => {
    const here = workspaceNav.find((item) => item.children && isPage(item.url));
    if (here) setOpen((prev) => (prev.has(here.id) ? prev : new Set(prev).add(here.id)));
  }, [isPage]);

  const mineActive = pathname === "/dashboard/briefs";

  return (
    <div
      className={cn(
        "flex min-h-0 shrink-0 flex-col transition-[width] duration-200 ease-out motion-reduce:transition-none",
        collapsed ? "w-[52px]" : "w-full xl:w-[220px]",
      )}
    >
      {/* Header: workspace switcher and the fold toggle */}
      <div
        className={cn(
          "flex h-[52px] shrink-0 items-center border-border/70 border-b",
          collapsed ? "justify-center" : "justify-between ps-3 pe-2",
        )}
      >
        {!collapsed ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                "flex h-8 min-w-0 items-center gap-2 rounded-[8px] px-1 font-semibold text-[14px] transition-colors duration-150 hover:bg-foreground/[0.05] aria-expanded:bg-foreground/[0.05]",
                focusRing,
              )}
            >
              <span
                aria-hidden="true"
                className="grid size-[22px] shrink-0 place-items-center rounded-[6px] bg-foreground text-background"
              >
                <PaneloMark className="size-3.5" />
              </span>
              <span className="truncate">CoinDayTime</span>
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              {/* Base UI: a menu label must sit inside the group it names. */}
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-[11.5px] text-muted-foreground">Workspaces</DropdownMenuLabel>
                <DropdownMenuItem className="gap-2.5 text-[13px]">
                  <span
                    aria-hidden="true"
                    className="grid size-4 place-items-center rounded-[4px] bg-foreground text-background"
                  >
                    <PaneloMark className="size-2.5" />
                  </span>
                  CoinDayTime
                  <span className="ms-auto text-[11.5px] text-muted-foreground">Current</span>
                </DropdownMenuItem>
                <DropdownMenuItem className="gap-2.5 text-[13px]">
                  <span aria-hidden="true" className="size-4 rounded-[4px] bg-foreground/15" />
                  Sandbox
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="gap-2.5 text-[13px]">
                <Plus aria-hidden="true" />
                Create workspace
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        {onClose ? (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={onClose}
            className={cn(trailing, "size-8 [&_svg]:size-4", focusRing)}
          >
            <X aria-hidden="true" />
          </button>
        ) : (
          <Tip label={collapsed ? "Expand sidebar · [" : "Collapse sidebar · ["}>
            <button
              type="button"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              onClick={togglePanel}
              className={cn(
                "grid size-8 cursor-pointer place-items-center rounded-[8px] text-muted-foreground transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground",
                collapsed && "bg-foreground/[0.06] text-foreground",
                focusRing,
              )}
            >
              <PanelLeft className="size-4" aria-hidden="true" />
            </button>
          </Tip>
        )}
      </div>

      {/* Command */}
      <div className={cn("shrink-0 pt-3", collapsed ? "flex justify-center" : "px-3")}>
        {collapsed ? (
          <Tip label="Command · /">
            <button
              type="button"
              aria-label="Open command menu"
              onClick={() => setCommandOpen(true)}
              className={cn(iconButton, "size-8 bg-foreground/[0.05] [&_svg]:size-4", focusRing)}
            >
              <Command aria-hidden="true" />
            </button>
          </Tip>
        ) : (
          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              setCommandOpen(true);
            }}
            className={cn(
              "flex h-8 w-full cursor-pointer items-center gap-2 rounded-[9px] bg-foreground/[0.03] px-2.5 text-[13.5px] text-muted-foreground/80 ring-1 ring-border/70 transition-colors duration-150 hover:bg-foreground/[0.05]",
              focusRing,
            )}
          >
            <Command className="size-3.5" aria-hidden="true" />
            <span className="flex-1 text-start">Command</span>
            <kbd className="font-sans text-[12px]">/</kbd>
          </button>
        )}
      </div>

      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]",
          // The list runs under the upgrade card; fade its last 24px so it reads as scrollable.
          !collapsed && "[mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)]",
        )}
      >
        <div className={cn("flex flex-col pb-3", collapsed && "items-center")}>
          {/* Quick rows */}
          <ul className={cn("flex flex-col gap-1 pt-3", collapsed ? "items-center" : "px-3")}>
            <NavRow
              href={overview.url}
              label={overview.title}
              icon={overview.icon}
              active={isPage(overview.url)}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
            <li>
              {collapsed ? (
                <Tip label={unread.size ? `Notifications · ${unread.size}` : "Notifications"}>
                  <button
                    type="button"
                    aria-label="Notifications"
                    onClick={() => setNotificationsOpen(true)}
                    className={cn(iconButton, "relative size-8 [&_svg]:size-4", focusRing)}
                  >
                    <Bell aria-hidden="true" />
                    {unread.size ? (
                      <span
                        aria-hidden="true"
                        className="absolute end-1.5 top-1.5 size-1.5 rounded-full bg-destructive"
                      />
                    ) : null}
                  </button>
                </Tip>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate?.();
                    setNotificationsOpen(true);
                  }}
                  className={cn(row, focusRing)}
                >
                  <Bell className="size-4 shrink-0 opacity-80" aria-hidden="true" />
                  <span className="flex-1 truncate text-start">Notifications</span>
                  {unread.size ? <span className={count}>{unread.size}</span> : null}
                </button>
              )}
            </li>
            <NavRow
              href={myTasks.url}
              label={myTasks.title}
              icon={myTasks.icon}
              active={mineActive}
              collapsed={collapsed}
              onNavigate={onNavigate}
              end={
                <Link
                  href={myTasks.create}
                  aria-label="New task"
                  onClick={onNavigate}
                  className={cn(trailing, focusRing)}
                >
                  <Plus aria-hidden="true" />
                </Link>
              }
            />
          </ul>

          <Divider collapsed={collapsed} />

          {collapsed ? (
            <ul className="flex flex-col items-center gap-1">
              {workspaceNav.map((item) => (
                <WorkspaceRow
                  key={item.id}
                  item={item}
                  collapsed
                  open={false}
                  onToggle={() => toggle(item.id)}
                  isPage={isPage}
                  isView={isView}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          ) : (
            <Section
              id="workspace"
              title="Workspace"
              open={open.has("workspace")}
              onToggle={() => toggle("workspace")}
              menu={[
                [
                  "Expand all",
                  () => setOpen((o) => new Set([...o, ...workspaceNav.filter((i) => i.children).map((i) => i.id)])),
                ],
                [
                  "Collapse all",
                  () => setOpen((o) => new Set([...o].filter((x) => !workspaceNav.some((i) => i.id === x)))),
                ],
              ]}
              onAdd={() => setCommandOpen(true)}
            >
              {workspaceNav.map((item) => (
                <WorkspaceRow
                  key={item.id}
                  item={item}
                  collapsed={false}
                  open={open.has(item.id)}
                  onToggle={() => toggle(item.id)}
                  isPage={isPage}
                  isView={isView}
                  onNavigate={onNavigate}
                />
              ))}
            </Section>
          )}

          <Divider collapsed={collapsed} />

          <AccountsSection
            list={list}
            setList={setList}
            collapsed={collapsed}
            open={open}
            toggle={toggle}
            setOpen={setOpen}
            params={params}
            pathname={pathname}
            onNavigate={onNavigate}
          />
        </div>
      </div>

      {!collapsed ? <LaunchCard /> : null}
    </div>
  );
}

/* ------------------------------------------------------------------- rail */

const RAIL = [overview, ...workspaceNav];

function Rail({ search }: { readonly search: string }) {
  const { setCommandOpen, setNotificationsOpen, setNavOpen, unread } = useShell();
  const { isPage } = useLocation(search);
  const [mode, setMode] = useSetting("mode");
  const dark = mode === "dark";

  return (
    <nav
      aria-label="Spaces"
      className="flex w-[52px] shrink-0 flex-col items-center border-border/70 border-e bg-foreground/[0.025]"
    >
      <div className="grid h-[52px] w-full shrink-0 place-items-center border-border/70 border-b">
        <Tip label="CoinDayTime">
          <Link
            href={overview.url}
            aria-label="CoinDayTime home"
            className={cn("grid size-8 place-items-center rounded-[9px] bg-foreground text-background", focusRing)}
          >
            <PaneloMark className="size-[18px]" />
          </Link>
        </Tip>
      </div>
      <ul className="mt-2 flex flex-col items-center gap-1">
        <li className="xl:hidden">
          <Tip label="Open sidebar">
            <button
              type="button"
              aria-label="Open sidebar"
              onClick={() => setNavOpen(true)}
              className={cn(iconButton, focusRing)}
            >
              <PanelLeft aria-hidden="true" />
            </button>
          </Tip>
        </li>
        <li>
          <Tip label="Search · ⌘K">
            <button
              type="button"
              aria-label="Search"
              onClick={() => setCommandOpen(true)}
              className={cn(iconButton, focusRing)}
            >
              <Search aria-hidden="true" />
            </button>
          </Tip>
        </li>
        <li>
          <Tip label="Notifications">
            <button
              type="button"
              aria-label={unread.size ? `Notifications, ${unread.size} unread` : "Notifications"}
              onClick={() => setNotificationsOpen(true)}
              className={cn(iconButton, "relative", focusRing)}
            >
              <Bell aria-hidden="true" />
              {unread.size ? (
                <span aria-hidden="true" className="absolute end-2 top-2 size-1.5 rounded-full bg-destructive" />
              ) : null}
            </button>
          </Tip>
        </li>
        <li aria-hidden="true" className="my-1 h-px w-6 bg-border/70" />
        {RAIL.map((item) => {
          const on = isPage(item.url);
          return (
            <li key={item.id}>
              <Tip label={item.title}>
                <Link
                  href={item.url}
                  aria-label={item.title}
                  aria-current={on ? "page" : undefined}
                  className={cn(iconButton, on && "bg-foreground/[0.08] text-foreground", focusRing)}
                >
                  <item.icon aria-hidden="true" />
                </Link>
              </Tip>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex flex-col items-center gap-1 pb-3">
        <Tip label={dark ? "Light mode" : "Dark mode"}>
          <button
            type="button"
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            onClick={() => setMode(dark ? "light" : "dark")}
            className={cn(iconButton, focusRing)}
          >
            {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </button>
        </Tip>
        <DropdownMenu>
          <DropdownMenuTrigger aria-label={`Account: ${ME.name}`} className={cn("mt-1 rounded-[8px]", focusRing)}>
            <Face person={ME} className="size-7 rounded-[8px]" />
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="end" className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="font-normal">
                <span className="block font-medium text-[13px] text-foreground">{ME.name}</span>
                <span className="block text-[12px] text-muted-foreground">{ME.email}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="gap-2.5 text-[13px]">
                <LogOut aria-hidden="true" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  );
}

/* ------------------------------------------------------------- composition */

const PAGE_ICON = Object.fromEntries(RAIL.map((p) => [p.id, p.icon])) as Record<string, NavIcon>;

/** ⌘K: pages and their views, accounts, records from the search index, create links, and shell actions. */
function useCommands(list: Account[]): CommandAction[] {
  const router = useRouter();
  const { togglePanel, panel } = useShell();
  const [mode, setMode] = useSetting("mode");
  const go = (url: string) => () => router.push(url);
  const kindIcon = {
    tasks: PAGE_ICON.search,
    notes: PAGE_ICON.briefs,
    contacts: PAGE_ICON.watchlist,
  } as const;
  return [
    ...RAIL.map((p) => ({ id: p.id, group: "Go to", label: p.title, icon: p.icon, run: go(p.url) })),
    ...workspaceNav.flatMap((p) =>
      (p.children ?? []).map((c) => ({
        id: c.id,
        group: "Views",
        label: `${p.title} · ${c.title}`,
        icon: p.icon,
        run: go(c.url),
      })),
    ),
    ...list.map((a) => ({
      id: `acc-${a.id}`,
      group: "Tracked tokens",
      label: a.name,
      icon: a.icon,
      tile: TILE[a.tone],
      run: go(accountUrl(a.id)),
    })),
    ...searchIndex.map((r) => ({
      id: r.id,
      group: "Shortcuts",
      label: r.title,
      hint: r.path,
      icon: kindIcon[r.kind],
      run: go(r.href),
    })),
    ...workspaceNav
      .filter((p) => p.create)
      .map((p) => ({
        id: `new-${p.id}`,
        group: "Create",
        label: `New ${p.title.toLowerCase().replace(/s$/, "")}`,
        icon: Plus,
        run: go(p.create ?? p.url),
      })),
    {
      id: "theme",
      group: "Actions",
      label: mode === "dark" ? "Switch to light mode" : "Switch to dark mode",
      icon: mode === "dark" ? Sun : Moon,
      run: () => setMode(mode === "dark" ? "light" : "dark"),
    },
    {
      id: "panel",
      group: "Actions",
      label: panel === "expanded" ? "Collapse sidebar" : "Expand sidebar",
      icon: PanelLeft,
      shortcut: "[",
      run: togglePanel,
    },
  ];
}

/** Reports the query string; the only part of the sidebar that waits on search params. */
function SearchSync({ onChange }: { readonly onChange: (search: string) => void }) {
  const search = useSearchParams().toString();
  useEffect(() => onChange(search), [search, onChange]);
  return null;
}

function DesktopSidebar() {
  const { commandOpen, setCommandOpen } = useShell();
  const [search, setSearch] = useState("");
  const [list, setList] = useState<Account[]>(seedAccounts);
  const commands = useCommands(list);
  return (
    <>
      <Suspense fallback={null}>
        <SearchSync onChange={setSearch} />
      </Suspense>
      <aside
        aria-label="CoinDayTime navigation"
        className="m-2.5 me-0 hidden shrink-0 select-none overflow-hidden rounded-2xl bg-card shadow-xs ring-1 ring-border/70 lg:flex"
      >
        <Rail search={search} />
        {/*
          Laptops (lg–xl) keep only the rail; the panel opens as a drawer from the rail's first button.
          From xl both panel shapes are rendered and the <html> preference picks one in CSS, so a
          folded panel is folded from the first paint, with no flash and no server round trip.
        */}
        <div className="hidden xl:flex xl:in-data-[sidebar-panel=collapsed]:hidden">
          <Panel search={search} collapsed={false} list={list} setList={setList} />
        </div>
        <div className="hidden xl:in-data-[sidebar-panel=collapsed]:flex">
          <Panel search={search} collapsed list={list} setList={setList} />
        </div>
      </aside>
      <MobileSidebar search={search} list={list} setList={setList} />
      <CommandMenu open={commandOpen} onOpenChange={setCommandOpen} actions={commands} />
    </>
  );
}

function MobileSidebar({
  search,
  list,
  setList,
}: {
  readonly search: string;
  readonly list: Account[];
  readonly setList: (update: (list: Account[]) => Account[]) => void;
}) {
  const { navOpen, setNavOpen } = useShell();
  const close = () => setNavOpen(false);
  return (
    <Sheet open={navOpen} onOpenChange={setNavOpen}>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="flex max-w-[85%] flex-col gap-0 bg-card p-0 data-[side=left]:w-[18rem] xl:hidden"
      >
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <Panel search={search} collapsed={false} onNavigate={close} onClose={close} list={list} setList={setList} />
      </SheetContent>
    </Sheet>
  );
}

/** The whole sidebar: rail and panel on desktop, the panel in a drawer below xl, and the ⌘K menu. */
export function Sidebar() {
  return <DesktopSidebar />;
}
