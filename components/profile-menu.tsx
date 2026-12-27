"use client";

import { ChevronDown, ClipboardList, KeyRound, LogOut, Package } from "lucide-react";
import Link from "next/link";
import { startTransition } from "react";
import { logout } from "@/features/auth/actions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";

const item = "min-h-11 cursor-pointer gap-3 rounded-lg px-3 text-base";

/** Everything about you, behind your name. */
export function ProfileMenu({ name, admin }: { name: string; admin: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-full pr-1 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary font-bold text-primary">{[...name][0]}</span>
        <span className="max-w-40 truncate max-sm:sr-only">{name}</span>
        <span className="sr-only">메뉴</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-2xl p-2">
        <DropdownMenuLabel className="truncate px-3 sm:hidden">{name}</DropdownMenuLabel>
        <DropdownMenuItem asChild className={item}><Link href="/orders"><Package />내 주문</Link></DropdownMenuItem>
        {admin && <DropdownMenuItem asChild className={item}><Link href="/admin"><ClipboardList />주문 관리</Link></DropdownMenuItem>}
        <DropdownMenuItem asChild className={item}><Link href="/auth/update-password"><KeyRound />비밀번호 바꾸기</Link></DropdownMenuItem>
        <DropdownMenuSeparator className="mx-1" />
        <DropdownMenuItem className={item} onSelect={() => startTransition(() => logout())}><LogOut />로그아웃</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
