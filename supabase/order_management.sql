-- Akwaaba Kitchen order management
-- Run this entire script in Supabase Dashboard > SQL Editor.
-- Uses the existing public.menu_items and public.restaurant_admins tables.

create extension if not exists pgcrypto;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_name text not null,
  table_number text not null,
  customer_note text,
  status text not null default 'new' check (status in ('new','confirmed','preparing','ready','completed','cancelled')),
  total numeric(12,2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  item_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create index if not exists orders_created_at_idx on public.orders(created_at desc);
create index if not exists orders_status_idx on public.orders(status);
create index if not exists order_items_order_id_idx on public.order_items(order_id);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Only authenticated, active restaurant admins may read or update orders.
drop policy if exists "Active admins can read orders" on public.orders;
create policy "Active admins can read orders" on public.orders for select to authenticated
using (exists (select 1 from public.restaurant_admins ra where ra.user_id = auth.uid() and ra.is_active = true));

drop policy if exists "Active admins can update orders" on public.orders;
create policy "Active admins can update orders" on public.orders for update to authenticated
using (exists (select 1 from public.restaurant_admins ra where ra.user_id = auth.uid() and ra.is_active = true))
with check (exists (select 1 from public.restaurant_admins ra where ra.user_id = auth.uid() and ra.is_active = true));

drop policy if exists "Active admins can read order items" on public.order_items;
create policy "Active admins can read order items" on public.order_items for select to authenticated
using (exists (select 1 from public.restaurant_admins ra where ra.user_id = auth.uid() and ra.is_active = true));

-- Customer checkout calls this RPC. Prices are read from menu_items, never trusted from the browser.
create or replace function public.place_customer_order(
  p_customer_name text,
  p_table_number text,
  p_customer_note text,
  p_items jsonb
) returns table(order_number text, total numeric)
language plpgsql security definer set search_path = public
as $$
declare
  v_order_id uuid;
  v_order_number text;
  v_total numeric(12,2) := 0;
  v_item jsonb;
  v_name text;
  v_qty integer;
  v_menu_id uuid;
  v_price numeric(12,2);
begin
  if coalesce(trim(p_customer_name),'') = '' then raise exception 'Customer name is required'; end if;
  if coalesce(trim(p_table_number),'') = '' then raise exception 'Table number is required'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Order must contain at least one item'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Too many order lines'; end if;

  v_order_number := 'AK-' || to_char(now() at time zone 'UTC','YYMMDD') || '-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,6));
  insert into public.orders(order_number,customer_name,table_number,customer_note,status,total)
  values(v_order_number,trim(p_customer_name),trim(p_table_number),nullif(trim(coalesce(p_customer_note,'')),''),'new',0)
  returning id into v_order_id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_name := trim(v_item->>'name');
    v_qty := (v_item->>'quantity')::integer;
    if v_name = '' or v_qty < 1 or v_qty > 50 then raise exception 'Invalid order item or quantity'; end if;
    select mi.id, mi.price into v_menu_id, v_price
      from public.menu_items mi
      where lower(mi.name) = lower(v_name) and mi.is_available = true
      limit 1;
    if v_menu_id is null then raise exception 'Menu item is unavailable: %', v_name; end if;
    insert into public.order_items(order_id,menu_item_id,item_name,quantity,unit_price,line_total)
      values(v_order_id,v_menu_id,v_name,v_qty,v_price,v_price*v_qty);
    v_total := v_total + (v_price*v_qty);
    v_menu_id := null;
    v_price := null;
  end loop;

  update public.orders set total=v_total where id=v_order_id;
  return query select v_order_number,v_total;
end;
$$;

revoke all on function public.place_customer_order(text,text,text,jsonb) from public;
grant execute on function public.place_customer_order(text,text,text,jsonb) to anon, authenticated;
grant select on public.orders, public.order_items to authenticated;
grant update(status,updated_at) on public.orders to authenticated;

-- Enable Supabase Realtime for incoming order notifications.
alter publication supabase_realtime add table public.orders;
