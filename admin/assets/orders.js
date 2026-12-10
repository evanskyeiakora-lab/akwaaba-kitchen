(async function () {
    'use strict';

    // ==========================================
    // 1. SUPABASE CONNECTION
    // ==========================================
    const { createClient } = window.supabase || {};
    if (!createClient || !window.AK_SUPABASE_URL || !window.AK_SUPABASE_KEY) {
        const message = document.getElementById('orders-message');
        if (message) message.textContent = 'Supabase is not configured. Check admin/config.js.';
        console.error('Supabase client or public configuration is missing.');
        return;
    }

    const client = createClient(window.AK_SUPABASE_URL, window.AK_SUPABASE_KEY);

    // ==========================================
    // 2. PAGE ELEMENTS AND VALID STATUSES
    // ==========================================
    const msg = document.getElementById('orders-message');
    const list = document.getElementById('orders-list');
    const filter = document.getElementById('status-filter');
    const audio = document.getElementById('order-chime');
    const soundButton = document.getElementById('enable-sound');
    const refreshButton = document.getElementById('refresh-orders');
    const logoutButton = document.getElementById('logout-button');
    const adminEmail = document.getElementById('admin-email');

    // These values match the orders_status_check constraint in Supabase.
    const VALID_STATUSES = ['new', 'confirmed', 'preparing', 'ready', 'served', 'cancelled'];
    const STATUS_LABELS = {
        new: 'New',
        confirmed: 'Confirmed',
        preparing: 'Preparing',
        ready: 'Ready',
        served: 'Served',
        cancelled: 'Cancelled'
    };

    let soundEnabled = false;
    let firstLoad = true;
    let knownOrders = new Set();
    let loading = false;
    let pendingReload = false;
    let channel = null;

    function esc(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[character]);
    }

    function money(value) {
        const amount = Number(value);
        return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
    }

    // Customer numbers are stored as digits with the Ghana country code (233).
    function customerWhatsAppUrl(phone, message) {
        const digits = String(phone || '').replace(/\D/g, '');
        if (digits.length < 8 || digits.length > 15) return null;
        return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
    }

    function statusMessage(order) {
        const firstName = String(order.customer_name || 'there').trim().split(/\s+/)[0];
        const messages = {
            new: `Hello ${firstName}, we have received your order ${order.order_number} at Akwaaba Kitchen. We will review it shortly.`,
            confirmed: `Hello ${firstName}, your order ${order.order_number} has been confirmed by Akwaaba Kitchen.`,
            preparing: `Hello ${firstName}, your order ${order.order_number} is now being prepared. Thank you for your patience.`,
            ready: `Hello ${firstName}, your order ${order.order_number} is ready. Thank you for choosing Akwaaba Kitchen.`,
            served: `Hello ${firstName}, your order ${order.order_number} has been served. Thank you for dining with Akwaaba Kitchen.`,
            cancelled: `Hello ${firstName}, unfortunately your order ${order.order_number} has been cancelled. Please contact Akwaaba Kitchen if you need assistance.`
        };
        const baseMessage = messages[order.status] || `Hello ${firstName}, there is an update to your order ${order.order_number} at Akwaaba Kitchen.`;
        if (order.tracking_token) {
            const trackingUrl = new URL('../track-order.html', window.location.href);
            trackingUrl.searchParams.set('token', order.tracking_token);
            return `${baseMessage}\n\nTrack your order: ${trackingUrl.toString()}`;
        }
        return baseMessage;
    }

    // ==========================================
    // 3. ADMIN AUTHENTICATION
    // ==========================================
    const { data: { session }, error: sessionError } = await client.auth.getSession();

    if (sessionError || !session) {
        location.href = 'login.html';
        return;
    }

    const { data: admin, error: adminError } = await client
        .from('restaurant_admins')
        .select('full_name, role, is_active')
        .eq('user_id', session.user.id)
        .maybeSingle();

    if (adminError || !admin || !admin.is_active) {
        await client.auth.signOut();
        location.href = 'login.html';
        return;
    }

    if (adminEmail) adminEmail.textContent = session.user.email || 'Administrator';

    if (logoutButton) {
        logoutButton.onclick = async function () {
            logoutButton.disabled = true;
            await client.auth.signOut();
            location.href = 'login.html';
        };
    }

    // ==========================================
    // 4. ORDER STATUS DROPDOWN
    // ==========================================
    function statusOptions(currentStatus) {
        return VALID_STATUSES.map(status => `
            <option value="${status}" ${currentStatus === status ? 'selected' : ''}>
                ${STATUS_LABELS[status]}
            </option>
        `).join('');
    }

    // ==========================================
    // 5. ORDER CARD
    // ==========================================
    function renderOrder(order, isNewOrder) {
        const status = VALID_STATUSES.includes(order.status) ? order.status : 'new';
        const items = (order.order_items || []).map(item => `
            <div>${Number(item.quantity) || 0} × ${esc(item.item_name)}
                — GH₵ ${money(item.line_total)}</div>
        `).join('');

        const table = order.table_number
            ? `Table ${esc(order.table_number)}`
            : 'No table assigned';

        const customerNote = order.customer_note
            ? `<div class="customer-note"><strong>Customer instructions:</strong><br>${esc(order.customer_note)}</div>`
            : '';

        const customerPhone = order.customer_phone
            ? `<div class="customer-phone"><strong>WhatsApp:</strong> ${esc(order.customer_phone)}</div>`
            : '<div class="customer-phone"><strong>WhatsApp:</strong> Not provided</div>';

        const whatsappButton = order.customer_phone
            ? `<button type="button" class="whatsapp-customer" data-order="${esc(order.id)}">WhatsApp customer ↗</button>`
            : '';

        return `
            <article class="order-card status-${status} ${isNewOrder ? 'new-order' : ''}"
                     data-id="${esc(order.id)}">
                <div class="order-head">
                    <h3>${esc(order.order_number)} · ${esc(order.customer_name)}</h3>
                    <strong class="order-total">GH₵ ${money(order.total)}</strong>
                </div>

                <div class="order-meta">
                    <span>${table}</span>
                    <span>·</span>
                    <time datetime="${esc(order.created_at)}">${esc(new Date(order.created_at).toLocaleString())}</time>
                    <span class="status-badge status-${status}">${STATUS_LABELS[status]}</span>
                    ${isNewOrder ? '<span class="status-badge status-new">New arrival</span>' : ''}
                </div>

                <div class="order-lines">
                    ${items || '<div>Order items are not available.</div>'}
                </div>

                ${customerPhone}
                ${customerNote}

                <div class="order-actions">
                    <label>
                        Status
                        <select class="status-select" data-order="${esc(order.id)}">
                            ${statusOptions(status)}
                        </select>
                    </label>
                    <button type="button" class="save-status" data-order="${esc(order.id)}">
                        Save status
                    </button>
                    ${whatsappButton}
                </div>
            </article>
        `;
    }

    // ==========================================
    // 6. SAVE A STATUS CHANGE
    // ==========================================
    async function saveOrderStatus(button) {
        const orderId = button.dataset.order;
        const select = list.querySelector(`select[data-order="${CSS.escape(orderId)}"]`);
        if (!select) return;

        const newStatus = select.value;
        if (!VALID_STATUSES.includes(newStatus)) {
            alert('Please choose a valid order status.');
            return;
        }

        button.disabled = true;
        button.textContent = 'Saving…';

        try {
            const { error } = await client
                .from('orders')
                .update({
                    status: newStatus,
                    updated_at: new Date().toISOString()
                })
                .eq('id', orderId);

            if (error) throw error;

            button.textContent = 'Saved';
            await load();
        } catch (error) {
            console.error('Status update error:', error);
            alert('Could not update status: ' + error.message);
            button.disabled = false;
            button.textContent = 'Save status';
        }
    }

    // ==========================================
    // 7. OPEN A PREPARED WHATSAPP STATUS MESSAGE
    // ==========================================
    function contactCustomer(button, orders) {
        const order = orders.find(item => item.id === button.dataset.order);
        if (!order || !order.customer_phone) {
            alert('This order does not have a customer WhatsApp number.');
            return;
        }

        const url = customerWhatsAppUrl(order.customer_phone, statusMessage(order));
        if (!url) {
            alert('The saved customer WhatsApp number is not valid.');
            return;
        }

        window.open(url, '_blank', 'noopener');
    }

    // ==========================================
    // 8. LOAD AND DISPLAY ORDERS
    // ==========================================
    async function load() {
        if (loading) {
            pendingReload = true;
            return;
        }

        loading = true;
        if (msg) msg.textContent = 'Refreshing orders…';
        if (refreshButton) refreshButton.disabled = true;

        try {
            // Always fetch all recent orders first. Filtering happens locally,
            // so new orders are detected even when a status filter is selected.
            const { data, error } = await client
                .from('orders')
                .select(`
                    id,
                    order_number,
                    status,
                    total,
                    table_number,
                    customer_name,
                    customer_phone,
                    customer_note,
                    tracking_token,
                    created_at,
                    order_items (
                        id,
                        item_name,
                        quantity,
                        unit_price,
                        line_total
                    )
                `)
                .order('created_at', { ascending: false })
                .limit(100);

            if (error) throw error;

            const orders = data || [];
            const newlyArrivedIds = new Set();

            orders.forEach(order => {
                if (!firstLoad && !knownOrders.has(order.id)) {
                    newlyArrivedIds.add(order.id);
                    if (soundEnabled && audio) {
                        audio.currentTime = 0;
                        audio.play().catch(error => {
                            console.warn('Order chime could not play:', error);
                        });
                    }
                }
            });

            knownOrders = new Set(orders.map(order => order.id));
            firstLoad = false;

            const selectedStatus = filter ? filter.value : 'all';
            const visibleOrders = selectedStatus === 'all'
                ? orders
                : orders.filter(order => order.status === selectedStatus);

            if (msg) {
                msg.textContent = `${visibleOrders.length} order(s) shown. Updates are live.`;
                msg.classList.toggle('success', visibleOrders.length > 0);
            }

            if (list) {
                list.innerHTML = visibleOrders.length
                    ? visibleOrders.map(order => renderOrder(order, newlyArrivedIds.has(order.id))).join('')
                    : '<div class="empty">No orders found for this filter.</div>';

                list.querySelectorAll('.save-status').forEach(button => {
                    button.addEventListener('click', () => saveOrderStatus(button));
                });

                list.querySelectorAll('.whatsapp-customer').forEach(button => {
                    button.addEventListener('click', () => contactCustomer(button, orders));
                });
            }
        } catch (error) {
            console.error('Order loading error:', error);
            if (msg) {
                msg.textContent = 'Could not load orders: ' + error.message;
                msg.classList.remove('success');
            }
        } finally {
            loading = false;
            if (refreshButton) refreshButton.disabled = false;

            if (pendingReload) {
                pendingReload = false;
                load();
            }
        }
    }

    // ==========================================
    // 8. REFRESH AND FILTER
    // ==========================================
    if (refreshButton) refreshButton.addEventListener('click', load);
    if (filter) filter.addEventListener('change', load);

    // ==========================================
    // 9. ENABLE SOUND ALERTS
    // ==========================================
    if (soundButton) {
        soundButton.addEventListener('click', async function () {
            if (!audio) {
                alert('Order notification audio could not be found.');
                return;
            }

            try {
                audio.muted = true;
                await audio.play();
                audio.pause();
                audio.currentTime = 0;
                audio.muted = false;
                soundEnabled = true;
                soundButton.textContent = 'Sound alerts enabled';
                soundButton.classList.add('sound-enabled');
            } catch (error) {
                audio.muted = false;
                alert('Please allow audio playback in your browser, then try again.');
            }
        });
    }

    // ==========================================
    // 10. INITIAL LOAD AND LIVE SUPABASE UPDATES
    // ==========================================
    await load();

    channel = client
        .channel('ak-orders-live')
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'orders' },
            () => load()
        )
        .subscribe((status) => {
            if (status === 'CHANNEL_ERROR') {
                console.error('Live order subscription failed. Use Refresh to check for new orders.');
            }
        });

    // Clean up the subscription if the page is being closed.
    window.addEventListener('pagehide', () => {
        if (channel) client.removeChannel(channel);
    });
})();
