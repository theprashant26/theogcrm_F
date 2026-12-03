import { createContext, useContext } from "react";

import type { ApiError } from "../api/errors";
import type { Me } from "../api/types";

export type SessionStatus = "booting" | "signed_out" | "signed_in";

export type SessionValue = {
  status: SessionStatus;
  me: Me | undefined;
  meError: ApiError | null;
  /** Call after a successful login with the access token it returned. */
  signedIn: (accessToken: string) => void;
  signOut: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => void;
};

export const SessionContext = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside <SessionProvider>.");
  return value;
}
