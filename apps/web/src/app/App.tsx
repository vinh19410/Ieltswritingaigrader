import { AppShell } from "./app-shell";
import { AuthTokenProvider } from "./auth-token-provider";

export default function App() {
  return (
    <AuthTokenProvider>
      <AppShell />
    </AuthTokenProvider>
  );
}
