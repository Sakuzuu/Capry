import { signOut } from "@/app/auth/actions";
import { Sidebar, type SidebarDestination } from "./sidebar";

export function SiteHeader({ email, displayName, active }: { email?: string; displayName?: string; active?: SidebarDestination }) {
  return (
    <Sidebar email={email} displayName={displayName} active={active} signOutControl={email ? <form action={signOut}><button type="submit">Cerrar sesión</button></form> : undefined} />
  );
}
