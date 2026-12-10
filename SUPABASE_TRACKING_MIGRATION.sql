-- Akwaaba Kitchen: secure customer order tracking
-- Adds a private, unguessable token to newly placed orders.
ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS tracking_token text;

CREATE UNIQUE INDEX IF NOT EXISTS orders_tracking_token_unique
ON public.orders (tracking_token)
WHERE tracking_token IS NOT NULL;

-- Use a separate RPC so the existing place_customer_order function remains untouched.

CREATE OR REPLACE FUNCTION public.place_customer_order_with_tracking(p_customer_name text, p_customer_phone text, p_table_number text, p_customer_note text, p_items jsonb)
 RETURNS TABLE(order_number text, total numeric, tracking_token text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
    v_order_id uuid;
    v_order_number text;
    v_total numeric(12,2) := 0;
    v_item jsonb;
    v_name text;
    v_qty integer;
    v_menu_id bigint;
    v_price numeric(12,2);
    v_customer_phone text;
    v_tracking_token text;
BEGIN
    IF COALESCE(TRIM(p_customer_name), '') = '' THEN
        RAISE EXCEPTION 'Customer name is required';
    END IF;

    IF COALESCE(TRIM(p_customer_phone), '') = '' THEN
        RAISE EXCEPTION 'Customer WhatsApp number is required';
    END IF;

    -- Store the number as digits only, including country code.
    v_customer_phone :=
        regexp_replace(p_customer_phone, '[^0-9]', '', 'g');

    IF v_customer_phone !~ '^[1-9][0-9]{7,14}$' THEN
        RAISE EXCEPTION 'Enter a valid WhatsApp number with country code';
    END IF;

    IF COALESCE(TRIM(p_table_number), '') = '' THEN
        RAISE EXCEPTION 'Table number is required';
    END IF;

    IF p_items IS NULL
       OR jsonb_typeof(p_items) <> 'array'
       OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Order must contain at least one item';
    END IF;

    IF jsonb_array_length(p_items) > 30 THEN
        RAISE EXCEPTION 'Too many order lines';
    END IF;

    v_tracking_token := encode(gen_random_bytes(32), 'hex');

    v_order_number :=
        'AK-' ||
        to_char(now() AT TIME ZONE 'UTC', 'YYMMDD') ||
        '-' ||
        upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));

    INSERT INTO public.orders (
        order_number,
        customer_name,
        customer_phone,
        table_number,
        customer_note,
        tracking_token,
        status,
        total
    )
    VALUES (
        v_order_number,
        trim(p_customer_name),
        v_customer_phone,
        trim(p_table_number),
        nullif(trim(coalesce(p_customer_note, '')), ''),
        v_tracking_token,
        'new',
        0
    )
    RETURNING id INTO v_order_id;

    FOR v_item IN
        SELECT value FROM jsonb_array_elements(p_items)
    LOOP
        v_name := trim(v_item->>'name');
        v_qty := (v_item->>'quantity')::integer;

        IF COALESCE(v_name, '') = ''
           OR v_qty IS NULL
           OR v_qty < 1
           OR v_qty > 50 THEN
            RAISE EXCEPTION 'Invalid order item or quantity';
        END IF;

        SELECT mi.id, mi.price
        INTO v_menu_id, v_price
        FROM public.menu_items mi
        WHERE lower(mi.name) = lower(v_name)
          AND mi.is_available = true
        LIMIT 1;

        IF v_menu_id IS NULL THEN
            RAISE EXCEPTION 'Menu item is unavailable: %', v_name;
        END IF;

        INSERT INTO public.order_items (
            order_id,
            menu_item_id,
            item_name,
            quantity,
            unit_price,
            line_total
        )
        VALUES (
            v_order_id,
            v_menu_id,
            v_name,
            v_qty,
            v_price,
            v_price * v_qty
        );

        v_total := v_total + (v_price * v_qty);

        v_menu_id := NULL;
        v_price := NULL;
    END LOOP;

    UPDATE public.orders
    SET total = v_total
    WHERE id = v_order_id;

    RETURN QUERY SELECT v_order_number, v_total, v_tracking_token;
END;
$function$;

-- This lookup exposes only order number, status, total, time and item summary.
CREATE OR REPLACE FUNCTION public.get_order_tracking(p_tracking_token text)
RETURNS TABLE (
    order_number text,
    status text,
    total numeric,
    created_at timestamptz,
    items jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
    SELECT
        o.order_number,
        o.status,
        o.total,
        o.created_at,
        COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'name', oi.item_name,
                        'quantity', oi.quantity,
                        'line_total', oi.line_total
                    )
                    ORDER BY oi.id
                )
                FROM public.order_items oi
                WHERE oi.order_id = o.id
            ),
            '[]'::jsonb
        ) AS items
    FROM public.orders o
    WHERE o.tracking_token = p_tracking_token
      AND p_tracking_token ~ '^[0-9a-f]{64}$'
    LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.get_order_tracking(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_order_tracking(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.place_customer_order_with_tracking(text,text,text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_customer_order_with_tracking(text,text,text,text,jsonb) TO anon, authenticated;
