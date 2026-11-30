document.addEventListener('DOMContentLoaded', async () => {
    const grid = document.getElementById('home-services');
    const note = document.getElementById('home-catalog-note');

    if (!grid) return;

    try {
        const result = await BC.request('servicios.php');
        const services = result.data || [];

        if (services.length) {
            grid.innerHTML = services
                .slice(0, 4)
                .map((item, index) => BC.card(item, index))
                .join('');
        } else {
            grid.innerHTML = `
                <div class="empty-state">
                    No hay servicios registrados todavía.
                </div>
            `;
        }
    } catch (_) {
        if (note) {
            note.hidden = false;
            note.textContent =
                'Vista previa: los precios mostrados corresponden a los datos de prueba. El catálogo se cargará desde MySQL cuando termines de configurar la conexión.';
        }
    }
});