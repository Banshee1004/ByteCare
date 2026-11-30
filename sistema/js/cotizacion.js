document.addEventListener('DOMContentLoaded', async () => {
    if (!await BC.ensureAuth()) return;

    const status = document.getElementById('quote-status');
    const clientSelect = document.getElementById('quote-client');
    const servicesNode = document.getElementById('quote-services');
    const saveButton = document.getElementById('quote-save');
    const cancelEdit = document.getElementById('quote-cancel-edit');

    const params = new URLSearchParams(location.search);
    const editId = params.get('id');

    let clients = [];
    let services = [];
    let currentQuote = null;

    const checkedItems = () => {
        return [
            ...servicesNode.querySelectorAll('[data-service-check]:checked')
        ].map(check => {
            const id = Number(check.value);

            const quantity = Math.max(
                1,
                parseInt(
                    servicesNode.querySelector(`[data-qty="${id}"]`)?.value || '1',
                    10
                ) || 1
            );

            const service = services.find(
                item => Number(item.id) === id
            );

            return service
                ? {
                    servicio_id: id,
                    cantidad: quantity,
                    nombre: service.nombre,
                    precio: Number(service.precio)
                }
                : null;
        }).filter(Boolean);
    };

    const renderSummary = () => {
        const items = checkedItems();

        const subtotal = Math.round(
            (
                items.reduce(
                    (sum, item) => sum + item.precio * item.cantidad,
                    0
                ) + Number.EPSILON
            ) * 100
        ) / 100;

        const tax = Math.round(
            (subtotal * 0.08 + Number.EPSILON) * 100
        ) / 100;

        const total = Math.round(
            (subtotal + tax + Number.EPSILON) * 100
        ) / 100;

        document.getElementById('quote-summary-lines').innerHTML = items.length
            ? items.map(item => `
                <div class="summary-line">
                    <span>
                        ${BC.escapeHTML(item.nombre)} × ${item.cantidad}
                    </span>
                    <strong>
                        ${BC.money(item.precio * item.cantidad)}
                    </strong>
                </div>
            `).join('')
            : `
                <div class="summary-line">
                    <span>Selecciona servicios</span>
                    <strong>B/. 0.00</strong>
                </div>
            `;

        document.getElementById('quote-subtotal').textContent =
            BC.money(subtotal);

        document.getElementById('quote-tax').textContent =
            BC.money(tax);

        document.getElementById('quote-total').textContent =
            BC.money(total);

        saveButton.disabled = !clientSelect.value || !items.length;
    };

    const renderServices = () => {
        servicesNode.innerHTML = services.length
            ? services.map(service => `
                <div class="service-pick">
                    <input
                        type="checkbox"
                        data-service-check
                        id="pick-service-${Number(service.id)}"
                        value="${Number(service.id)}"
                        aria-label="Seleccionar ${BC.escapeHTML(service.nombre)}"
                    >

                    <label for="pick-service-${Number(service.id)}">
                        <b>${BC.escapeHTML(service.nombre)}</b>
                        <small>
                            Precio actual: ${BC.money(service.precio)}
                            ${
                                BC.normalize(service.nombre).includes('por hora')
                                    ? ' por hora'
                                    : ''
                            }
                        </small>
                    </label>

                    <div class="qty-wrap">
                        <label for="qty-${Number(service.id)}">
                            Cantidad
                        </label>
                        <input
                            class="qty-input"
                            id="qty-${Number(service.id)}"
                            data-qty="${Number(service.id)}"
                            type="number"
                            min="1"
                            step="1"
                            value="1"
                            disabled
                        >
                    </div>
                </div>
            `).join('')
            : `
                <div class="empty-state">
                    No hay servicios registrados en la base de datos.
                </div>
            `;

        servicesNode.querySelectorAll('[data-service-check]').forEach(check => {
            check.addEventListener('change', () => {
                const qty = servicesNode.querySelector(
                    `[data-qty="${check.value}"]`
                );

                qty.disabled = !check.checked;
                renderSummary();
            });
        });

        servicesNode.querySelectorAll('[data-qty]').forEach(input => {
            input.addEventListener('input', renderSummary);
        });
    };

    try {
        const [clientResponse, serviceResponse] = await Promise.all([
            BC.request('clientes.php'),
            BC.request('servicios.php')
        ]);

        clients = clientResponse.data || [];
        services = serviceResponse.data || [];

        clientSelect.innerHTML = `
            <option value="">Selecciona un cliente</option>
        ` + clients.map(client => `
            <option value="${Number(client.id)}">
                ${BC.escapeHTML(client.nombre)} — ${BC.escapeHTML(client.correo)}
            </option>
        `).join('');

        document.getElementById('no-clients-help').hidden =
            clients.length !== 0;

        renderServices();
    } catch (error) {
        BC.showStatus(status, error.message, 'error');

        servicesNode.innerHTML = `
            <div class="empty-state">
                No se pudo cargar el catálogo. Verifica la conexión con MySQL.
            </div>
        `;

        saveButton.disabled = true;
        return;
    }

    clientSelect.addEventListener('change', renderSummary);

    const loadForEdit = async () => {
        if (!editId) {
            renderSummary();
            return;
        }

        try {
            const result = await BC.request(
                `cotizaciones.php?id=${encodeURIComponent(editId)}`
            );

            currentQuote = result.data.cotizacion;

            document.getElementById('quote-page-title').textContent =
                `Editar ${currentQuote.codigo}`;

            saveButton.innerHTML =
                'Guardar cambios <span class="arrow">→</span>';

            cancelEdit.hidden = false;
            clientSelect.value = String(currentQuote.cliente_id);

            (result.data.detalles || []).forEach(detail => {
                const serviceId = Number(detail.servicio_id);

                const check = servicesNode.querySelector(
                    `[data-service-check][value="${serviceId}"]`
                );

                const qty = servicesNode.querySelector(
                    `[data-qty="${serviceId}"]`
                );

                if (check && qty) {
                    check.checked = true;
                    qty.disabled = false;
                    qty.value = detail.cantidad;
                }
            });

            renderSummary();

            BC.showStatus(
                status,
                `Editando la cotización ${currentQuote.codigo}. Al guardar se recalcularán los importes con los precios actuales del catálogo.`,
                'info'
            );
        } catch (error) {
            BC.showStatus(status, error.message, 'error');
            saveButton.disabled = true;
        }
    };

    cancelEdit.addEventListener('click', () => {
        location.href = 'cotizacion.html';
    });

    saveButton.addEventListener('click', async () => {
        const items = checkedItems();

        if (!clientSelect.value) {
            BC.showStatus(status, 'Selecciona un cliente.', 'error');
            return;
        }

        if (!items.length) {
            BC.showStatus(
                status,
                'Selecciona al menos un servicio.',
                'error'
            );
            return;
        }

        /*
        Confirmación antes de guardar una edición
         */
        if (currentQuote) {
            const confirmed = await BC.confirm({
                title: 'Guardar cambios',
                message: `¿Deseas guardar los cambios en la cotización ${currentQuote.codigo}? El subtotal, el impuesto y el total se recalcularán.`,
                confirmText: 'Guardar cambios',
                icon: 'edit'
            });

            if (!confirmed) return;
        }

        saveButton.disabled = true;
        saveButton.textContent = 'Guardando…';

        try {
            const payload = {
                cliente_id: Number(clientSelect.value),
                items: items.map(item => ({
                    servicio_id: item.servicio_id,
                    cantidad: item.cantidad
                }))
            };

            const result = await BC.request(
                currentQuote
                    ? `cotizaciones.php?id=${encodeURIComponent(currentQuote.id)}`
                    : 'cotizaciones.php',
                {
                    method: currentQuote ? 'PUT' : 'POST',
                    body: JSON.stringify(payload)
                }
            );

            const quote = result.data.cotizacion;

            BC.showStatus(
                status,
                `Cotización ${quote.codigo} guardada correctamente. Total: ${BC.money(quote.total)}.`,
                'success'
            );

            setTimeout(() => {
                location.href =
                    `reportes.html?guardada=${encodeURIComponent(quote.codigo)}`;
            }, 900);
        } catch (error) {
            BC.showStatus(status, error.message, 'error');
            saveButton.disabled = false;

            saveButton.innerHTML = currentQuote
                ? 'Guardar cambios <span class="arrow">→</span>'
                : 'Guardar cotización <span class="arrow">→</span>';
        }
    });

    await loadForEdit();
});