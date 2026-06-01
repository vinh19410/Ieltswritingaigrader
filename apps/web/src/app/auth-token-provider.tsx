import { useAuth } from "@clerk/clerk-react";
import { setTokenGetter } from "./api-client";

export function AuthTokenProvider({ children }: { children: React.ReactNode }) {
  const { getToken } = useAuth();

  setTokenGetter(() => getToken());

  return <>{children}</>;
}
