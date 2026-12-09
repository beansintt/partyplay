import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Smartphone } from 'lucide-react';
import { BRAND } from '@shared/catalog';

export default function Join() {
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const digits = code.replace(/\D/g, '').slice(0, 4);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (digits.length !== 4) return setError('Room codes have 4 digits.');
    setBusy(true);
    try {
      const r = await fetch(`/api/rooms/${BRAND.codePrefix}-${digits}`);
      if (!r.ok) throw new Error('Room not found — check the code on the big screen.');
      nav(`/play/${BRAND.codePrefix}-${digits}`);
    } catch (err) {
      setError((err as Error).message);
    } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="card p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-bg3 text-lime"><Smartphone size={26} /></span>
        <h1 className="font-display text-2xl font-bold mt-4">Join a room</h1>
        <p className="text-muted mt-2 text-sm">Enter the code shown on the big screen, or just scan its QR code with your camera.</p>
        <form onSubmit={submit} className="mt-6 space-y-3">
          <div className="flex items-center justify-center gap-2 font-display text-3xl font-bold">
            <span className="text-muted">{BRAND.codePrefix}-</span>
            <input autoFocus inputMode="numeric" pattern="[0-9]*" value={digits} onChange={(e) => { setCode(e.target.value); setError(''); }}
              className="input w-36 text-center text-3xl font-display tracking-[0.3em]" placeholder="0000" aria-label="Room code digits" />
          </div>
          {error && <p className="text-sm text-[#F37B6B]">{error}</p>}
          <button className="btn-primary w-full" disabled={busy || digits.length !== 4}>{busy ? 'Checking…' : 'Join'}</button>
        </form>
      </div>
    </div>
  );
}
