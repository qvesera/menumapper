'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Users } from 'lucide-react';
import { useOnline } from '@/lib/use-online';
import { Toast } from '@/components/toast';
import { TableTab } from '@/components/TableTab';

interface TableJoinProps {
  code: string;
  viewer: { id: string; email: string; displayName: string } | null;
}

export function TableJoin({ code, viewer }: TableJoinProps) {
  const online = useOnline();
  const [toast, setToast] = useState<string | null>(null);

  return (
    <div className="app-shell min-h-screen flex flex-col">
      <header className="flex items-center justify-between px-4 py-3 border-b border-[#EBE4DA] bg-[#FAF7F2]">
        <Link href="/venues" className="flex items-center gap-1.5">
          <Users className="w-4 h-4 text-[#C85A32]" />
          <span className="text-[12px] font-extrabold tracking-tight text-[#231B16]">DishLog table</span>
        </Link>
        {!viewer && (
          <Link
            href={`/login?next=/table/${code}`}
            className="rounded-full bg-[#C85A32] px-3 py-1 text-[11px] font-bold text-white"
          >
            Sign in
          </Link>
        )}
      </header>

      {!online && (
        <div
          role="status"
          className="bg-[#231B16] px-3 py-1.5 text-center text-[11px] font-semibold text-white"
        >
          Offline — table changes disabled
        </div>
      )}

      <main className="flex-1 overflow-y-auto pb-24">
        <TableTab initialCode={code} viewer={viewer} online={online} onToast={setToast} />
      </main>

      <Toast open={toast !== null} message={toast ?? ''} onClose={() => setToast(null)} />
    </div>
  );
}
