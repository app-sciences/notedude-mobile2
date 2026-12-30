// Which notes the app shows (spec §3.5, §5.1): the sample notes while signed out, your account's
// notes once signed in. The two stores never share anything; switching remounts the screens.
import type { ReactNode } from "react";

import { useAccount } from "@/store/account";
import { AccountNotesProvider } from "@/store/accountNotes";
import { CloudNotesProvider } from "@/store/cloudNotes";
import { FilterProvider } from "@/store/filter";
import { NotesProvider } from "@/store/notes";

export function NotesSpace({ children, sendDelayMs }: { children: ReactNode; sendDelayMs?: number }) {
  const account = useAccount();
  if (account.state === "loading") return null;
  if (account.state === "signedOut") {
    return (
      <NotesProvider key="sample">
        <FilterProvider>{children}</FilterProvider>
      </NotesProvider>
    );
  }
  if (account.cloud) {
    return (
      <CloudNotesProvider key={account.cloud.uid} uid={account.cloud.uid} cloud={account.cloud.notes}>
        <FilterProvider>{children}</FilterProvider>
      </CloudNotesProvider>
    );
  }
  return (
    <AccountNotesProvider
      key="account"
      backend={account.backend}
      onSignedOut={account.markEnded}
      {...(sendDelayMs !== undefined ? { sendDelayMs } : {})}
    >
      <FilterProvider>{children}</FilterProvider>
    </AccountNotesProvider>
  );
}
