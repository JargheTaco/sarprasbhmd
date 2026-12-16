alter table public.loan_requests
  add column if not exists driver_name text;

notify pgrst, 'reload schema';
