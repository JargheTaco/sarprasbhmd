-- Install the atomic asset deletion routine used by DELETE /api/assets.
alter table public.loan_requests add column if not exists asset_snapshot jsonb;

create table if not exists public.loan_request_items (
  id text primary key,
  loan_request_id text not null references public.loan_requests(id) on delete cascade,
  asset_id text not null references public.assets(id),
  created_at timestamptz not null default now(),
  unique (loan_request_id, asset_id)
);

create table if not exists public.maintenance_records (
  id text primary key,
  ticket_number text unique not null,
  asset_id text not null references public.assets(id),
  type text not null,
  category text not null,
  title text not null,
  description text,
  technician_name text,
  scheduled_date date not null,
  completed_date date,
  cost integer not null default 0,
  status text not null,
  action_taken text,
  spare_parts text,
  created_at timestamptz not null default now()
);

create or replace function public.delete_assets_preserving_history(p_asset_ids text[])
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  active_ticket text;
  deleted_count integer;
begin
  if p_asset_ids is null or cardinality(p_asset_ids) = 0 then
    return jsonb_build_object('success', false, 'code', 'NO_ASSETS', 'message', 'Tidak ada aset yang dipilih.');
  end if;

  perform 1 from public.assets where id = any(p_asset_ids) for update;
  if not found then
    return jsonb_build_object('success', false, 'code', 'NOT_FOUND', 'message', 'Aset tidak ditemukan.');
  end if;

  perform 1 from public.loan_requests where asset_id = any(p_asset_ids) for update;
  select ticket_code into active_ticket
  from public.loan_requests
  where asset_id = any(p_asset_ids)
    and status in ('PENDING_APPROVAL', 'PENDING_STAFF', 'PENDING_HEAD', 'PENDING_ADMIN_UMUM', 'APPROVED', 'IN_USE')
  limit 1;

  if active_ticket is not null then
    return jsonb_build_object(
      'success', false,
      'code', 'ACTIVE_LOAN',
      'message', format('Aset masih digunakan pada peminjaman aktif %s dan belum dapat dihapus.', active_ticket)
    );
  end if;

  if exists (select 1 from public.loan_request_items where asset_id = any(p_asset_ids)) then
    return jsonb_build_object(
      'success', false,
      'code', 'LINKED_LOAN_ITEM',
      'message', 'Aset masih tercatat sebagai perlengkapan pada riwayat peminjaman.'
    );
  end if;

  if exists (select 1 from public.maintenance_records where asset_id = any(p_asset_ids)) then
    return jsonb_build_object(
      'success', false,
      'code', 'LINKED_MAINTENANCE',
      'message', 'Aset masih memiliki riwayat perawatan.'
    );
  end if;

  update public.loan_requests as loan
  set asset_snapshot = jsonb_build_object(
        'name', asset.name,
        'code', asset.code,
        'category', asset.category,
        'location', asset.location,
        'specs', asset.specs,
        'condition', asset.condition
      ),
      asset_id = null
  from public.assets as asset
  where loan.asset_id = asset.id
    and asset.id = any(p_asset_ids);

  delete from public.assets where id = any(p_asset_ids);
  get diagnostics deleted_count = row_count;

  return jsonb_build_object(
    'success', true,
    'message', 'Aset dan gedung berhasil dihapus. Riwayat peminjaman tetap disimpan.',
    'deleted_count', deleted_count
  );
end;
$$;
