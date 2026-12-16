import { MessageCircle, Phone } from 'lucide-react';

const APPROVAL_CONTACTS = [
  {
    role: 'Kepala Sarpras',
    name: 'Bu Umi',
    phone: '08156405157',
    whatsapp: '628156405157',
  },
  {
    role: 'Kepala BAUK',
    name: 'Pak Sidiq',
    phone: '081326971699',
    whatsapp: '6281326971699',
  },
] as const;

export function ApprovalContacts({ ticketCode }: { ticketCode: string }) {
  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-left">
      <div className="mb-4">
        <h3 className="font-bold text-slate-900">Hubungi untuk tindak lanjut verifikasi</h3>
        <p className="mt-1 text-xs text-slate-600">
          Sertakan kode tiket di atas saat menghubungi Kepala Sarpras dan Kepala BAUK.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {APPROVAL_CONTACTS.map(contact => {
          const message = encodeURIComponent(
            `Halo ${contact.name}, saya ingin menindaklanjuti pengajuan peminjaman dengan kode tiket ${ticketCode}. Mohon bantu proses verifikasi. Terima kasih.`
          );

          return (
            <div key={contact.role} className="rounded-xl border border-amber-200 bg-white p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{contact.role}</p>
              <p className="mt-0.5 font-bold text-slate-900">{contact.name}</p>
              <p className="mt-1 font-mono text-sm text-slate-700">{contact.phone}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={`https://wa.me/${contact.whatsapp}?text=${message}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
                <a
                  href={`tel:+${contact.whatsapp}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Telepon
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
