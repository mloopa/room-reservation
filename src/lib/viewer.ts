import { cookies } from "next/headers";
import { adminCookieName } from "@/lib/admin-auth";
import { userCookieName, viewerFrom, type Viewer } from "@/lib/access";

export async function currentViewer(): Promise<Viewer | null> {
  const jar = await cookies();
  return viewerFrom({
    session: jar.get(userCookieName)?.value,
    admin: jar.get(adminCookieName)?.value,
  });
}
