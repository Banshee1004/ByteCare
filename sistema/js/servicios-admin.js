document.addEventListener('DOMContentLoaded', async () => {
    if (!await BC.ensureAuth()) return;

    const form = document.getElementById('service-form');
    const status = document.getElementById('admin-services-status');
    const body = document.getElementById('admin-services-body');
    const search = document.getElementById('admin-service-search');
    const count = document.getElementById('service-count');
    const idField = document.getElementById('service-id');
    const title = document.getElementById('service-form-title');
    const save = document.getElementById('service-save');
    const cancel = document.getElementById('service-cancel');

    let services = [];

    /*
    ===== Restricción del nombre del servicio (crear y editar) =====
     */
    const nameField = form.elements.nombre;
    const NAME_MAX = 30;
    const NAME_MAX_SPACES = 4;

    const cleanName = value => {
        let text = value
            .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ.,&'\- ]/g, '')
            .replace(/ {2,}/g, ' ')
            .replace(/^ /, '');

        const parts = text.split(' ');

        if (parts.length > NAME_MAX_SPACES + 1) {
            text = parts.slice(0, NAME_MAX_SPACES + 1).join(' ');
        }

        return text.slice(0, NAME_MAX);
    };

    const nameError = () => {
        const name = nameField.value.trim();

        if (!name) return 'Escribe el nombre del servicio.';
        if (/\d/.test(name)) return 'El nombre no puede contener números.';
        if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ.,&'\- ]+$/.test(name)) {
            return "El nombre solo puede tener letras, espacios y los signos . , & ' -";
        }
        if (name.length < 3 || name.length > NAME_MAX) return `El nombre debe tener entre 3 y ${NAME_MAX} caracteres.`;
        if ((name.match(/ /g) || []).length > NAME_MAX_SPACES) return 'El nombre puede tener como máximo 4 espacios.';

        const taken = services.some(service =>
            String(service.id) !== String(idField.value)
            && BC.normalize(service.nombre) === BC.normalize(name)
        );

        if (taken) return 'Ya existe un servicio con ese nombre.';

        return '';
    };

    nameField.addEventListener('input', () => {
        const clean = cleanName(nameField.value);
        if (clean !== nameField.value) nameField.value = clean;
        nameField.setCustomValidity(nameError());
    });

    nameField.addEventListener('blur', () => {
        nameField.value = nameField.value.trim();
        nameField.setCustomValidity(nameError());
    });

    const resetForm = () => {
        form.reset();
        idField.value = '';
        nameField.setCustomValidity('');
        title.textContent = 'Añadir servicio';
        save.textContent = 'Guardar servicio';
        cancel.hidden = true;
    };

    const render = () => {
        const q = BC.normalize(search.value.trim());

        const filtered = services.filter(service =>
            BC.normalize(service.nombre).includes(q)
        );

        count.textContent = `${services.length} ${
            services.length === 1 ? 'servicio' : 'servicios'
        }`;

        body.innerHTML = filtered.length
            ? filtered.map(service => `
                <tr>
                    <td>
                        <span class="table-primary">
                            ${BC.escapeHTML(service.nombre)}
                        </span>
                        <span class="table-secondary">
                            ID ${Number(service.id)}
                        </span>
                    </td>

                    <td>
                        <span class="table-primary">
                            ${BC.money(service.precio)}
                        </span>
                    </td>

                    <td>
                        <div class="table-actions">
                            <button
                                class="icon-btn"
                                type="button"
                                data-edit="${Number(service.id)}"
                            >
                                Editar
                            </button>

                            <button
                                class="icon-btn danger"
                                type="button"
                                data-delete="${Number(service.id)}"
                            >
                                Eliminar
                            </button>
                        </div>
                    </td>
                </tr>
            `).join('')
            : `
                <tr>
                    <td colspan="3" class="table-empty">
                        ${
                            services.length
                                ? 'No hay resultados para la búsqueda.'
                                : 'No hay servicios registrados.'
                        }
                    </td>
                </tr>
            `;
    };

    const load = async () => {
        try {
            const result = await BC.request('servicios.php');

            services = result.data || [];

            render();
            BC.hideStatus(status);
        } catch (error) {
            BC.showStatus(status, error.message, 'error');

            body.innerHTML = `
                <tr>
                    <td colspan="3" class="table-empty">
                        No se pudo consultar el catálogo.
                    </td>
                </tr>
            `;
        }
    };

    form.addEventListener('submit', async event => {
        event.preventDefault();
        BC.hideStatus(status);

        nameField.value = nameField.value.trim();
        nameField.setCustomValidity(nameError());

        if (!form.checkValidity()) {
            form.reportValidity(); // muestra el aviso debajo de cada campo con error
            return;
        }

        const id = idField.value;
        const nombre = form.elements.nombre.value.trim();
        const precio = form.elements.precio.value;

        if (
            !nombre ||
            precio === '' ||
            !Number.isFinite(Number(precio)) ||
            Number(precio) < 0
        ) {
            BC.showStatus(
                status,
                'Introduce un nombre y un precio válido que no sea negativo.',
                'error'
            );
            return;
        }

        /*
        Confirmación antes de guardar una edición
         */
        if (id) {
            const original = services.find(service => String(service.id) === String(id)) || {};
            const changes = [
                original.nombre !== nombre && 'nombre',
                Number(original.precio) !== Number(precio) && 'precio'
            ].filter(Boolean);

            if (!changes.length) {
                BC.showStatus(status, 'No hay cambios para guardar.', 'info');
                return;
            }

            const detail = changes.includes('precio')
                ? ` El precio pasará de ${BC.money(original.precio)} a ${BC.money(precio)}; las cotizaciones ya guardadas conservan su precio.`
                : '';

            const confirmed = await BC.confirm({
                title: 'Guardar cambios',
                message: `¿Deseas guardar los cambios de «${original.nombre || 'este servicio'}»?${detail}`,
                confirmText: 'Guardar cambios',
                icon: 'edit'
            });

            if (!confirmed) return;
        }

        save.disabled = true;
        save.textContent = 'Guardando…';

        try {
            await BC.request(
                id
                    ? `servicios.php?id=${encodeURIComponent(id)}`
                    : 'servicios.php',
                {
                    method: id ? 'PUT' : 'POST',
                    body: JSON.stringify({ nombre, precio })
                }
            );

            BC.showStatus(
                status,
                id
                    ? 'Servicio actualizado.'
                    : 'Servicio guardado en MySQL.',
                'success'
            );

            resetForm();
            await load();
        } catch (error) {
            BC.showStatus(status, error.message, 'error');
        } finally {
            save.disabled = false;
            save.textContent = idField.value
                ? 'Guardar cambios'
                : 'Guardar servicio';
        }
    });

    cancel.addEventListener('click', resetForm);
    search.addEventListener('input', render);

    body.addEventListener('click', async event => {
        const editButton = event.target.closest('[data-edit]');
        const deleteButton = event.target.closest('[data-delete]');

        if (editButton) {
            const service = services.find(
                item => Number(item.id) === Number(editButton.dataset.edit)
            );

            if (!service) return;

            idField.value = service.id;
            form.elements.nombre.value = service.nombre;
            form.elements.precio.value = Number(service.precio).toFixed(2);
            nameField.setCustomValidity('');
            BC.clearFormErrors(form);

            title.textContent = 'Editar servicio';
            save.textContent = 'Guardar cambios';
            cancel.hidden = false;

            form.elements.nombre.focus();

            if (window.innerWidth < 900) {
                form.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        }

        if (deleteButton) {
            const service = services.find(
                item => Number(item.id) === Number(deleteButton.dataset.delete)
            );

            if (
                !service ||
                !await BC.confirm({
                    title: 'Eliminar servicio',
                    message: `¿Deseas eliminar «${service.nombre}»? Si se ha usado en una cotización, no se podrá eliminar.`,
                    confirmText: 'Eliminar',
                    danger: true
                })
            ) {
                return;
            }

            try {
                await BC.request(
                    `servicios.php?id=${encodeURIComponent(service.id)}`,
                    { method: 'DELETE' }
                );

                BC.showStatus(status, 'Servicio eliminado.', 'success');
                await load();
            } catch (error) {
                BC.showStatus(status, error.message, 'error');
            }
        }
    });

    await load();
});