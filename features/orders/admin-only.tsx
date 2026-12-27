import { ToLibrary } from "@/components/album-hidden";
import { Notice } from "@/components/app-shell";
import { requireUser } from "@/lib/auth/user";
import { isAdmin } from "@/lib/orders";

export const NotForYou = () => <Notice title="볼 수 없는 페이지예요." action={<ToLibrary />}>관리자로 등록된 계정으로 로그인해 주세요.</Notice>;

/** Null when the signed-in person is not an admin. */
export async function requireAdmin(path: string) {
  const { supabase } = await requireUser(path);
  return (await isAdmin(supabase)) ? supabase : null;
}
