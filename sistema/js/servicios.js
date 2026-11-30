document.addEventListener('DOMContentLoaded', async () => {
    const grid = document.getElementById('services-grid');
    const search = document.getElementById('service-search');
    const filter = document.getElementById('service-filter');
    const status = document.getElementById('services-status');
    const note = document.getElementById('catalog-note');

    if (!grid) return;

    let services = [];

    try {
        const result = await BC.request('servicios.php');

        services = result.data || [];

        if (!services.length) {
            BC.showStatus(
                status,
                'Todavía no hay servicios guardados en la base de datos.',
                'info'
            );
        } else {
            BC.hideStatus(status);
        }

    } catch (error) {
        services = BC.fallbackServices;

        BC.showStatus(
            status,
            'Vista previa: no fue posible consultar MySQL. Se muestran los servicios de prueba; no son una confirmación de conexión.',
            'warning'
        );

        if (note) {
            note.textContent =
                'Al publicar la carpeta completa y configurar api/config.php, el catálogo se consultará desde la base de datos.';
        }
    }

    const render = () => {
        const term = BC.normalize(search.value.trim());
        const category = filter.value;

        const filtered = services.filter(service => {
            const meta = BC.serviceInfo(service);

            return (
                (!term || BC.normalize(service.nombre).includes(term)) &&
                (category === 'all' || meta.category === category)
            );
        });

        grid.innerHTML = filtered.length
            ? filtered
                .map((service, index) => BC.card(service, index))
                .join('')
            : `
                <div class="empty-state" style="grid-column:1/-1">
                    No encontramos servicios que coincidan. Prueba con otra búsqueda.
                </div>
            `;
    };

    search.addEventListener('input', render);
    filter.addEventListener('change', render);

    render();
});