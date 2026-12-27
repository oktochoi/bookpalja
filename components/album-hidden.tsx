import Link from "next/link";
import { Notice } from "./app-shell";
import { Button } from "./ui/button";

export const ToLibrary = () => <Button asChild variant="outline" className="h-12 px-6"><Link href="/library">내 책장으로</Link></Button>;

/** The same answer for "does not exist" and "not yours", so ids reveal nothing. */
export const AlbumHidden = () => <Notice title="이 앨범을 볼 수 없어요." action={<ToLibrary />}>초대받은 앨범이라면 방장에게 확인해 주세요.</Notice>;
