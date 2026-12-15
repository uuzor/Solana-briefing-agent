"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { useSetting } from "@/lib/preferences/store";

import { NOTIFICATIONS } from "./notifications-data";

export type PanelState = "expanded" | "collapsed";

type Shell = {
  /** Mobile navigation drawer. */
  navOpen: boolean;
  setNavOpen: (open: boolean) => void;
  /** Sidebar panel: full or icons only. Toggled by its button and the "[" key. */
  panel: PanelState;
  togglePanel: () => void;
  /** The ⌘K command menu. */
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  /** The notifications popover in the top bar; the sidebar opens it too. */
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  /** Ids of notifications not yet read. */
  unread: ReadonlySet<string>;
  markRead: (id: string) => void;
  markAllRead: () => void;
};

const ShellContext = createContext<Shell | null>(null);

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/** Shared state between the sidebar, the mobile drawer and the top bar, plus the app's shortcuts. */
export function ShellProvider({ children }: { readonly children: ReactNode }) {
  const [navOpen, setNavOpen] = useState(false);
  // A saved preference: the boot script puts it on <html> before paint, so the layout stays static.
  const [panel, setPanel] = useSetting("sidebar");
  const [commandOpen, setCommandOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unread, setUnread] = useState<ReadonlySet<string>>(
    () => new Set(NOTIFICATIONS.filter((n) => n.unread).map((n) => n.id)),
  );

  const togglePanel = useCallback(() => {
    setPanel(document.documentElement.getAttribute("data-sidebar-panel") === "collapsed" ? "expanded" : "collapsed");
  }, [setPanel]);

  // ⌘K or "/" opens the command menu; "[" folds the sidebar panel. Never while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((open) => !open);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === "/") {
        e.preventDefault();
        setCommandOpen(true);
      } else if (e.key === "[") {
        e.preventDefault();
        togglePanel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePanel]);

  const value = useMemo<Shell>(
    () => ({
      navOpen,
      setNavOpen,
      panel,
      togglePanel,
      commandOpen,
      setCommandOpen,
      notificationsOpen,
      setNotificationsOpen,
      unread,
      markRead: (id) =>
        setUnread((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        }),
      markAllRead: () => setUnread(new Set()),
    }),
    [navOpen, panel, togglePanel, commandOpen, notificationsOpen, unread],
  );

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell() {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error("useShell must be used inside <ShellProvider>");
  return shell;
}
