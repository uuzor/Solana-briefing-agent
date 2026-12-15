import { Suspense } from "react";

import { NotesBody, NotesView } from "./_components/notes-view";

export default function Page() {
  return (
    // The fallback is the same screen with an empty query, so the page is never blank.
    <Suspense fallback={<NotesBody />}>
      <NotesView />
    </Suspense>
  );
}
