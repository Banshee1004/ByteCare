document.addEventListener('DOMContentLoaded', async () => {
    if (!await BC.ensureAuth()) return;

    const form = document.getElementById('report-filters');
    const status = document.getElementById('reports-status');
    const body = document.getElementById('reports-body');
    const clientSelect = document.getElementById('filter-client');
    const codeSearch = document.getElementById('code-search');
    const detailBox = document.getElementById('report-detail');

    let rows = [];

    const qs = new URLSearchParams(location.search);
    const savedCode = qs.get('guardada');

    const fmtDate = value => {
        if (!value) return '—';

        const date = new Date(`${value}T12:00:00`);

        return Number.isNaN(date.getTime())
            ? value
            : new Intl.DateTimeFormat('es-PA', {
                dateStyle: 'medium'
            }).format(date);
    };

    const render = () => {
        const term = BC.normalize(codeSearch.value.trim());

        const filtered = rows.filter(row =>
            !term || BC.normalize(row.codigo).includes(term)
        );

        document.getElementById('report-count').textContent =
            String(filtered.length);

        document.getElementById('report-subtotal').textContent =
            BC.money(
                filtered.reduce((sum, row) => sum + Number(row.subtotal), 0)
            );

        document.getElementById('report-total').textContent =
            BC.money(
                filtered.reduce((sum, row) => sum + Number(row.total), 0)
            );

        document.getElementById('report-result-label').textContent =
            `${filtered.length} ${
                filtered.length === 1 ? 'registro' : 'registros'
            }`;

        body.innerHTML = filtered.length
            ? filtered.map(row => `
                <tr>
                    <td>
                        <span class="table-secondary">
                            ${fmtDate(row.fecha)}
                        </span>
                    </td>

                    <td>
                        <span class="table-primary">
                            ${BC.escapeHTML(row.codigo)}
                        </span>
                    </td>

                    <td>${BC.escapeHTML(row.cliente)}</td>
                    <td>${BC.money(row.subtotal)}</td>
                    <td>${BC.money(row.impuesto)}</td>

                    <td>
                        <span class="table-primary">
                            ${BC.money(row.total)}
                        </span>
                    </td>

                    <td>
                        <div class="table-actions">
                            <button
                                class="icon-btn"
                                type="button"
                                data-detail="${Number(row.id)}"
                            >
                                Detalle
                            </button>

                            <a
                                class="icon-btn"
                                href="cotizacion.html?id=${Number(row.id)}"
                            >
                                Editar
                            </a>

                            <button
                                class="icon-btn danger"
                                type="button"
                                data-delete="${Number(row.id)}"
                            >
                                Eliminar
                            </button>
                        </div>
                    </td>
                </tr>
            `).join('')
            : `
                <tr>
                    <td colspan="7" class="table-empty">
                        No hay cotizaciones que coincidan con estos filtros.
                    </td>
                </tr>
            `;
    };

    const load = async () => {
        BC.hideStatus(status);
        detailBox.hidden = true;

        const query = new URLSearchParams();

        if (document.getElementById('date-from').value) {
            query.set(
                'desde',
                document.getElementById('date-from').value
            );
        }

        if (document.getElementById('date-to').value) {
            query.set(
                'hasta',
                document.getElementById('date-to').value
            );
        }

        if (clientSelect.value) {
            query.set('cliente_id', clientSelect.value);
        }

        try {
            const result = await BC.request(
                `cotizaciones.php${
                    query.toString() ? '?' + query.toString() : ''
                }`
            );

            rows = result.data || [];
            render();

            if (savedCode) {
                BC.showStatus(
                    status,
                    `Cotización ${savedCode} guardada. Puedes revisar sus datos en el registro.`,
                    'success'
                );
            }
        } catch (error) {
            BC.showStatus(status, error.message, 'error');

            body.innerHTML = `
                <tr>
                    <td colspan="7" class="table-empty">
                        No se pudieron consultar las cotizaciones.
                    </td>
                </tr>
            `;
        }
    };

    try {
        const result = await BC.request('clientes.php');

        clientSelect.innerHTML = `
            <option value="">Todos los clientes</option>
        ` + (result.data || []).map(client => `
            <option value="${Number(client.id)}">
                ${BC.escapeHTML(client.nombre)}
            </option>
        `).join('');
    } catch (_) {
        // El listado mostrará el error de conexión.
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();

        const from = document.getElementById('date-from').value;
        const to = document.getElementById('date-to').value;

        if (from && to && from > to) {
            BC.showStatus(
                status,
                'La fecha inicial no puede ser posterior a la fecha final.',
                'error'
            );
            return;
        }

        await load();
    });

    document.getElementById('clear-filters').addEventListener(
        'click',
        async () => {
            form.reset();
            codeSearch.value = '';
            await load();
        }
    );

    codeSearch.addEventListener('input', render);

    body.addEventListener('click', async event => {
        const detailButton = event.target.closest('[data-detail]');
        const deleteButton = event.target.closest('[data-delete]');

        if (detailButton) {
            try {
                const result = await BC.request(
                    `cotizaciones.php?id=${encodeURIComponent(
                        detailButton.dataset.detail
                    )}`
                );

                const quote = result.data.cotizacion;
                const lines = result.data.detalles || [];

                detailBox.hidden = false;

                detailBox.innerHTML = `
                    <div class="panel" style="background:#f8f9ff">
                        <div class="panel-head">
                            <div>
                                <h3>
                                    ${BC.escapeHTML(quote.codigo)}
                                    · ${BC.escapeHTML(quote.cliente)}
                                </h3>
                                <p>Fecha: ${fmtDate(quote.fecha)}</p>
                            </div>

                            <button
                                type="button"
                                class="icon-btn"
                                id="hide-detail"
                            >
                                Cerrar ×
                            </button>
                        </div>

                        <div class="quote-lines">
                            ${lines.map(line => `
                                <div class="quote-line">
                                    <span>
                                        ${BC.escapeHTML(line.servicio_nombre)}
                                        × ${Number(line.cantidad)}
                                        <small>
                                            (${BC.money(line.precio_unitario)} c/u)
                                        </small>
                                    </span>
                                    <strong>${BC.money(line.importe)}</strong>
                                </div>
                            `).join('')}
                        </div>

                        <div class="summary-line">
                            <span>Subtotal</span>
                            <strong>${BC.money(quote.subtotal)}</strong>
                        </div>

                        <div class="summary-line">
                            <span>Impuesto (8 %)</span>
                            <strong>${BC.money(quote.impuesto)}</strong>
                        </div>

                        <div class="summary-total">
                            <div>
                                <span>Total</span>
                                <strong class="sum-number">
                                    ${BC.money(quote.total)}
                                </strong>
                            </div>
                        </div>
                    </div>
                `;

                document.getElementById('hide-detail').addEventListener(
                    'click',
                    () => {
                        detailBox.hidden = true;
                    }
                );

                detailBox.scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest'
                });
            } catch (error) {
                BC.showStatus(status, error.message, 'error');
            }
        }

        if (deleteButton) {
            const quote = rows.find(
                row => Number(row.id) === Number(deleteButton.dataset.delete)
            );

            if (
                !quote ||
                !await BC.confirm({
                    title: 'Eliminar cotización',
                    message: `¿Deseas eliminar la cotización ${quote.codigo}? Sus líneas de detalle también se eliminarán. Esta acción no se puede deshacer.`,
                    confirmText: 'Eliminar',
                    danger: true
                })
            ) {
                return;
            }

            try {
                await BC.request(
                    `cotizaciones.php?id=${encodeURIComponent(quote.id)}`,
                    { method: 'DELETE' }
                );

                BC.showStatus(
                    status,
                    `Cotización ${quote.codigo} eliminada.`,
                    'success'
                );

                await load();
            } catch (error) {
                BC.showStatus(status, error.message, 'error');
            }
        }
    });

    document.getElementById('export-csv').addEventListener('click', () => {
        const term = BC.normalize(codeSearch.value.trim());

        const filtered = rows.filter(row =>
            !term || BC.normalize(row.codigo).includes(term)
        );

        if (!filtered.length) {
            BC.showStatus(
                status,
                'No hay registros para exportar con los filtros actuales.',
                'warning'
            );
            return;
        }

        const quote = value =>
            `"${String(value ?? '').replace(/"/g, '""')}"`;

        const matrix = [
            ['Fecha', 'N.º cotización', 'Cliente', 'Subtotal', 'Impuesto', 'Total'],
            ...filtered.map(row => [
                row.fecha,
                row.codigo,
                row.cliente,
                Number(row.subtotal).toFixed(2),
                Number(row.impuesto).toFixed(2),
                Number(row.total).toFixed(2)
            ])
        ];

        const csv = '\uFEFF' +
            matrix.map(row => row.map(quote).join(';')).join('\r\n');

        const url = URL.createObjectURL(
            new Blob([csv], {
                type: 'text/csv;charset=utf-8;'
            })
        );

        const a = document.createElement('a');

        a.href = url;
        a.download = 'bytecare_cotizaciones.csv';

        document.body.appendChild(a);
        a.click();
        a.remove();

        URL.revokeObjectURL(url);
    });

    await load();
});