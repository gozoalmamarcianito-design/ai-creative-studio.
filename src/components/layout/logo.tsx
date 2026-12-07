import Link from "next/link";
import { Sparkles } from "lucide-react";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 font-semibold text-white">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 shadow-lg shadow-violet-900/40">
        <Sparkles className="h-5 w-5" />
      </span>
      <span className="leading-tight">
        AI Creative <span className="text-violet-300">Studio</span>
      </span>
    </Link>
  );
}
