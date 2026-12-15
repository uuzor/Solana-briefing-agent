import { Suspense } from "react";

import { ContactsBody, ContactsScreen } from "./_components/contacts-screen";

export default function Page() {
  return (
    // The fallback is the same screen with an empty query, so the page is never blank.
    <Suspense fallback={<ContactsBody />}>
      <ContactsScreen />
    </Suspense>
  );
}
