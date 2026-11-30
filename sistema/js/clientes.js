document.addEventListener('DOMContentLoaded', async () => {
    if (!await BC.ensureAuth()) return;

    const form = document.getElementById('client-form');
    const status = document.getElementById('clients-status');
    const body = document.getElementById('clients-body');
    const search = document.getElementById('client-search');
    const count = document.getElementById('client-count');
    const idField = document.getElementById('client-id');
    const title = document.getElementById('client-form-title');
    const save = document.getElementById('client-save');
    const cancel = document.getElementById('client-cancel');

    let clients = [];

    /*
    ===== Restricciones del formulario (crear y editar) =====
    Son las mismas reglas que valida api/clientes.php.
     */
    const nameField = form.elements.nombre;
    const emailField = form.elements.correo;
    const phoneField = form.elements.telefono;

    const NAME_MAX = 20;
    const NAME_MAX_SPACES = 4;
    const EMAIL_MAX = 30;

    // Nombre: sin números ni símbolos raros, sin espacios dobles, máximo 4 espacios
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

    // Correo: sin espacios y en minúsculas
    const cleanEmail = value => value.replace(/\s/g, '').toLowerCase().slice(0, EMAIL_MAX);

    // Teléfono: solo números, sin 0 al inicio, máximo 8 números y guion automático
    const formatPhone = (value, deleting = false) => {
        const digits = value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 8);

        if (digits.length > 4) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
        if (digits.length === 4 && !deleting) return `${digits}-`;

        return digits;
    };

    const otherClients = () => clients.filter(
        client => String(client.id) !== String(idField.value)
    );

    const nameError = () => {
        const name = nameField.value.trim();

        if (!name) return 'Escribe el nombre o razón social.';
        if (/\d/.test(name)) return 'El nombre no puede contener números.';
        if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ.,&'\- ]+$/.test(name)) {
            return "El nombre solo puede tener letras, espacios y los signos . , & ' -";
        }
        if (name.length < 3 || name.length > NAME_MAX) return 'El nombre debe tener entre 3 y 20 caracteres.';
        if ((name.match(/ /g) || []).length > NAME_MAX_SPACES) return 'El nombre puede tener como máximo 4 espacios.';

        return '';
    };

    const emailError = () => {
        const email = emailField.value.trim().toLowerCase();

        if (!email) return 'Escribe el correo electrónico.';
        if (/\s/.test(email)) return 'El correo no puede contener espacios.';
        if (email.length > EMAIL_MAX) return 'El correo puede tener como máximo 30 caracteres.';
        if (!/^[a-z0-9._%+\-]+@([a-z0-9\-]+\.)+[a-z]{2,}$/.test(email)) {
            return 'Introduce un correo válido con dominio completo, por ejemplo nombre@gmail.com.';
        }
        if (otherClients().some(client => String(client.correo).toLowerCase() === email)) {
            return 'Ya existe un cliente con ese correo electrónico.';
        }

        return '';
    };

    const phoneError = () => {
        const phone = phoneField.value.trim();

        if (!phone) return 'Escribe el número de teléfono.';
        if (!/^\d{4}-\d{4}$/.test(phone)) return 'El teléfono debe tener el formato 0000-0000 (8 números).';
        if (phone.startsWith('0')) return 'El teléfono no puede iniciar con 0.';
        if (otherClients().some(client => client.telefono === phone)) {
            return 'Ya existe un cliente con ese número de teléfono.';
        }

        return '';
    };

    // Aplica los mensajes a cada campo; el navegador los muestra al intentar guardar
    const validateFields = () => {
        const checks = [
            [nameField, nameError()],
            [emailField, emailError()],
            [phoneField, phoneError()]
        ];

        checks.forEach(([field, message]) => field.setCustomValidity(message));

        return checks.map(([, message]) => message).filter(Boolean);
    };

    nameField.addEventListener('input', () => {
        const clean = cleanName(nameField.value);
        if (clean !== nameField.value) nameField.value = clean;
        nameField.setCustomValidity(nameError());
    });

    emailField.addEventListener('input', () => {
        const clean = cleanEmail(emailField.value);
        if (clean !== emailField.value) emailField.value = clean;
        emailField.setCustomValidity(emailError());
    });

    phoneField.addEventListener('input', event => {
        const deleting = String(event.inputType || '').startsWith('delete');
        const formatted = formatPhone(phoneField.value, deleting);
        if (formatted !== phoneField.value) phoneField.value = formatted;
        phoneField.setCustomValidity(phoneError());
    });

    // Si pegan un nombre con espacios al final, se limpian al salir del campo
    nameField.addEventListener('blur', () => {
        nameField.value = nameField.value.trim();
        nameField.setCustomValidity(nameError());
    });

    const dateLabel = value => {
        if (!value) return '—';

        const date = new Date(String(value).replace(' ', 'T'));

        return Number.isNaN(date.getTime())
            ? String(value)
            : new Intl.DateTimeFormat('es-PA', {
                dateStyle: 'medium'
            }).format(date);
    };

    const resetForm = () => {
        form.reset();
        idField.value = '';
        [nameField, emailField, phoneField].forEach(field => field.setCustomValidity(''));
        title.textContent = 'Añadir cliente';
        save.textContent = 'Guardar cliente';
        cancel.hidden = true;
    };

    const render = () => {
        const q = BC.normalize(search.value.trim());

        const shown = clients.filter(client =>
            [
                client.nombre,
                client.correo,
                client.telefono
            ].some(value => BC.normalize(value).includes(q))
        );

        count.textContent = `${clients.length} ${
            clients.length === 1 ? 'cliente' : 'clientes'
        }`;

        body.innerHTML = shown.length
            ? shown.map(client => `
                <tr>
                    <td>
                        <span class="table-primary">
                            ${BC.escapeHTML(client.nombre)}
                        </span>
                        <span class="table-secondary">
                            ${BC.escapeHTML(client.correo)}
                        </span>
                    </td>
                    <td>${BC.escapeHTML(client.telefono)}</td>
                    <td>${dateLabel(client.creado_en)}</td>
                    <td>
                        <div class="table-actions">
                            <button
                                class="icon-btn"
                                type="button"
                                data-edit="${Number(client.id)}"
                            >
                                Editar
                            </button>
                            <button
                                class="icon-btn danger"
                                type="button"
                                data-delete="${Number(client.id)}"
                            >
                                Eliminar
                            </button>
                        </div>
                    </td>
                </tr>
            `).join('')
            : `
                <tr>
                    <td colspan="4" class="table-empty">
                        ${
                            clients.length
                                ? 'No hay clientes que coincidan con la búsqueda.'
                                : 'No hay clientes registrados.'
                        }
                    </td>
                </tr>
            `;
    };

    const load = async () => {
        try {
            const result = await BC.request('clientes.php');

            clients = result.data || [];

            render();
            BC.hideStatus(status);
        } catch (error) {
            BC.showStatus(status, error.message, 'error');

            body.innerHTML = `
                <tr>
                    <td colspan="4" class="table-empty">
                        No se pudo consultar la base de datos.
                    </td>
                </tr>
            `;
        }
    };

    form.addEventListener('submit', async event => {
        event.preventDefault();
        BC.hideStatus(status);

        const id = idField.value;

        nameField.value = nameField.value.trim();

        const errors = validateFields();

        if (errors.length) {
            form.reportValidity(); // muestra el aviso debajo de cada campo con error
            return;
        }

        const data = {
            nombre: nameField.value.trim(),
            correo: emailField.value.trim().toLowerCase(),
            telefono: phoneField.value.trim()
        };

        /*
        Confirmación antes de guardar una edición
         */
        if (id) {
            const original = clients.find(client => String(client.id) === String(id)) || {};
            const changes = [
                original.nombre !== data.nombre && 'nombre',
                String(original.correo || '').toLowerCase() !== data.correo && 'correo',
                original.telefono !== data.telefono && 'teléfono'
            ].filter(Boolean);

            if (!changes.length) {
                BC.showStatus(status, 'No hay cambios para guardar.', 'info');
                return;
            }

            const confirmed = await BC.confirm({
                title: 'Guardar cambios',
                message: `¿Deseas guardar los cambios de ${original.nombre || 'este cliente'}?`,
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
                    ? `clientes.php?id=${encodeURIComponent(id)}`
                    : 'clientes.php',
                {
                    method: id ? 'PUT' : 'POST',
                    body: JSON.stringify(data)
                }
            );

            BC.showStatus(
                status,
                id
                    ? 'Cliente actualizado correctamente.'
                    : 'Cliente guardado correctamente en MySQL.',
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
                : 'Guardar cliente';
        }
    });

    cancel.addEventListener('click', resetForm);
    search.addEventListener('input', render);

    body.addEventListener('click', async event => {
        const editButton = event.target.closest('[data-edit]');
        const deleteButton = event.target.closest('[data-delete]');

        if (editButton) {
            const client = clients.find(
                item => Number(item.id) === Number(editButton.dataset.edit)
            );

            if (!client) return;

            idField.value = client.id;
            form.elements.nombre.value = client.nombre;
            form.elements.correo.value = client.correo;
            form.elements.telefono.value = client.telefono;

            // Los datos antiguos se revisan con las reglas nuevas al guardar
            [nameField, emailField, phoneField].forEach(field => field.setCustomValidity(''));
            BC.clearFormErrors(form);

            title.textContent = 'Editar cliente';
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
            const client = clients.find(
                item => Number(item.id) === Number(deleteButton.dataset.delete)
            );

            if (
                !client ||
                !await BC.confirm({
                    title: 'Eliminar cliente',
                    message: `¿Deseas eliminar a ${client.nombre}? Si tiene cotizaciones asociadas, no se podrá eliminar.`,
                    confirmText: 'Eliminar',
                    danger: true
                })
            ) {
                return;
            }

            try {
                await BC.request(
                    `clientes.php?id=${encodeURIComponent(client.id)}`,
                    { method: 'DELETE' }
                );

                BC.showStatus(status, 'Cliente eliminado.', 'success');
                await load();
            } catch (error) {
                BC.showStatus(status, error.message, 'error');
            }
        }
    });

    await load();
});