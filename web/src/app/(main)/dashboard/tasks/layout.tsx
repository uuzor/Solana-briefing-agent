import { type ReactNode, Suspense } from "react";

import { TasksShell } from "./_components/tasks-shell";
import { TasksProvider, TasksUrl } from "./_components/tasks-store";

/** Board and list share one store and one frame, so switching views keeps every change. */
export default function TasksLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <TasksProvider>
      {/* Only the URL reader waits on search params; the views render without it. */}
      <Suspense fallback={null}>
        <TasksUrl />
      </Suspense>
      <TasksShell>{children}</TasksShell>
    </TasksProvider>
  );
}
