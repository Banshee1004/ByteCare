(() => {
    const apiRoot = 'api';

    const fallbackServices = [
        {
            id: 1,
            nombre: 'Mantenimiento Preventivo PC',
            precio: 35.00
        },
        {
            id: 2,
            nombre: 'Formateo e Instalación SO',
            precio: 50.00
        },
        {
            id: 3,
            nombre: 'Remoción de Malware',
            precio: 45.00
        },
        {
            id: 4,
            nombre: 'Soporte Remoto por hora',
            precio: 20.00
        }
    ];

    const serviceMeta = [
        {
            tag: 'CUIDADO',
            category: 'cuidado',
            desc: 'Revisión y limpieza para mantener tu equipo en mejores condiciones.',
            accent: '#345dff',
            tint: '#e8edff',
            icon: `
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                >
                    <rect x="3" y="4" width="18" height="13" rx="2"/>
                    <path d="M8 21h8M12 17v4M8 9h8M8 12h4"/>
                </svg>
            `
        },
        {
            tag: 'INSTALACIÓN',
            category: 'instalacion',
            desc: 'Instalación y configuración inicial del sistema operativo.',
            accent: '#7652f6',
            tint: '#f0e9ff',
            icon: `
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                >
                    <rect x="3" y="3" width="18" height="14" rx="2"/>
                    <path d="M8 21h8M12 17v4M8 8l2.5 2.5L15.5 6"/>
                </svg>
            `
        },
        {
            tag: 'SEGURIDAD',
            category: 'seguridad',
            desc: 'Detección y limpieza de software malicioso.',
            accent: '#68962b',
            tint: '#edfad2',
            icon: `
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                >
                    <path d="M12 3l8 3v5c0 5-3.4 8-8 10-4.6-2-8-5-8-10V6l8-3Z"/>
                    <path d="M9 12l2 2 4-4"/>
                </svg>
            `
        },
        {
            tag: 'ASISTENCIA',
            category: 'asistencia',
            desc: 'Orientación y asistencia técnica a distancia.',
            accent: '#d94d83',
            tint: '#ffedf4',
            icon: `
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                >
                    <path d="M4 13v-2a8 8 0 0 1 16 0v2"/>
                    <rect x="3" y="12" width="4" height="7" rx="2"/>
                    <rect x="17" y="12" width="4" height="7" rx="2"/>
                    <path d="M17 19c-.7 1.3-2 2-4 2h-1"/>
                </svg>
            `
        }
    ];

    const normalize = value => {
        return String(value ?? '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
    };

    const escapeHTML = value => {
        return String(value ?? '').replace(
            /[&<>"']/g,
            char => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            })[char]
        );
    };

    const money = value => {
        return `B/. ${Number(value || 0).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}`;
    };

    const serviceInfo = service => {
        const name = normalize(service.nombre);

        if (name.includes('formateo') || name.includes('instalacion')) {
            return serviceMeta[1];
        }

        if (name.includes('malware') || name.includes('virus')) {
            return serviceMeta[2];
        }

        if (name.includes('remoto')) {
            return serviceMeta[3];
        }

        return serviceMeta[0];
    };

    const card = (service, index = 0) => {
        const meta = serviceInfo(service);
        const price = Number(service.precio || 0);
        const isHourly = normalize(service.nombre).includes('por hora');

        return `
            <article
                class="service-card"
                style="--card-accent:${meta.accent};--card-tint:${meta.tint}"
            >
                <div class="service-icon">
                    ${meta.icon}
                </div>

                <div class="service-tag">
                    ${meta.tag}
                </div>

                <h3>${escapeHTML(service.nombre)}</h3>

                <p>${meta.desc}</p>

                <div class="service-card-bottom">
                    <span class="service-price">
                        ${money(price)}
                        ${isHourly ? ' <small>/ hora</small>' : ''}
                    </span>

                    <a
                        class="card-link"
                        href="acceso.html"
                        aria-label="Gestionar una cotización para ${escapeHTML(service.nombre)}"
                    >
                        ↗
                    </a>
                </div>
            </article>
        `;
    };

    async function request(path, options = {}) {
        const headers = {
            'Accept': 'application/json',
            ...(options.headers || {})
        };

        if (options.body && !(options.body instanceof FormData)) {
            headers['Content-Type'] = 'application/json';
        }

        /*
        InfinityFree (plan gratuito) bloquea PUT y DELETE.
        Se envían como POST con ?_method=..., y api/bootstrap.php restaura el método.
         */
        let url = `${apiRoot}/${path}`;
        const method = String(options.method || 'GET').toUpperCase();

        if (method === 'PUT' || method === 'DELETE') {
            url += `${url.includes('?') ? '&' : '?'}_method=${method}`;
            options = { ...options, method: 'POST' };
        }

        let response;

        try {
            response = await fetch(url, {
                credentials: 'same-origin',
                ...options,
                headers
            });
        } catch (_) {
            throw new Error(
                'No se pudo contactar con la API. Comprueba que el sitio esté alojado en InfinityFree y que los archivos PHP estén publicados.'
            );
        }

        let payload;

        try {
            payload = await response.json();
        } catch (_) {
            payload = {
                error: 'El servidor no devolvió JSON. Comprueba la configuración de PHP.'
            };
        }

        if (!response.ok || payload.ok === false) {
            const error = new Error(
                payload.error || `Error HTTP ${response.status}`
            );

            error.status = response.status;

            throw error;
        }

        return payload;
    }

    function showStatus(element, message, type = 'info') {
        if (!element) return;

        element.className = `status show ${type}`;
        element.textContent = message;
    }

    function hideStatus(element) {
        if (!element) return;

        element.className = 'status';
        element.textContent = '';
    }

    async function ensureAuth() {
        try {
            const result = await request('sesion.php');

            if (result.authenticated) {
                return true;
            }
        } catch (_) {
            // Redirecciona; la pantalla de acceso explica el estado.
        }

        const next =
            `${location.pathname.split('/').pop()}${location.search}`;

        location.replace(
            `acceso.html?next=${encodeURIComponent(next)}`
        );

        return false;
    }

    async function logout() {
        try {
            await request('auth.php', {
                method: 'DELETE'
            });
        } catch (_) {
            // Redirige de todos modos.
        }

        location.href = 'acceso.html';
    }

    document.addEventListener('DOMContentLoaded', () => {
        const toggle = document.querySelector('.mobile-toggle');
        const nav = document.querySelector('.nav');

        if (toggle && nav) {
            toggle.addEventListener('click', () => {
                const isOpen = nav.classList.toggle('open');

                toggle.setAttribute(
                    'aria-expanded',
                    String(isOpen)
                );

                toggle.textContent = isOpen ? '×' : '☰';
            });
        }

        document.querySelectorAll('[data-logout]').forEach(button => {
            button.addEventListener('click', logout);
        });

        showAdminHeaderIfLogged();
    });

    /*
    En las páginas públicas (Inicio, Catálogo, Nosotros) la barra trae
    el botón "Acceso al panel". Si el administrador ya inició sesión,
    se cambia por la MISMA barra de las páginas del panel
    (Inicio, Catálogo, Servicios, Clientes, Cotización, Reportes y Salir).
    Si se cambia la barra del panel en los HTML, actualizar también esta lista.
     */
    const adminLinks = [
        ['index.html', 'Inicio'],
        ['servicios.html', 'Catálogo'],
        ['servicios-admin.html', 'Servicios'],
        ['clientes.html', 'Clientes'],
        ['cotizacion.html', 'Cotización'],
        ['reportes.html', 'Reportes']
    ];

    async function showAdminHeaderIfLogged() {
        const loginButton = document.querySelector('.header-login');
        const nav = document.querySelector('.site-header .nav');

        // Solo aplica a páginas públicas que tienen el botón de acceso
        if (!loginButton || !nav) return;

        let result;

        try {
            result = await request('sesion.php');
        } catch (_) {
            return; // Sin conexión con la API: se deja la barra pública
        }

        if (!result || !result.authenticated) return;

        const currentPage = location.pathname.split('/').pop() || 'index.html';

        nav.replaceChildren(...adminLinks.map(([href, text]) => {
            const link = document.createElement('a');
            link.href = href;
            link.textContent = text;

            if (href === currentPage) {
                link.className = 'active';
            }

            return link;
        }));

        const logoutButton = document.createElement('button');
        logoutButton.className = 'btn btn-outline btn-small';
        logoutButton.type = 'button';
        logoutButton.dataset.logout = '';
        logoutButton.textContent = 'Salir ↗';
        logoutButton.addEventListener('click', logout);

        loginButton.replaceWith(logoutButton);
    }

    /*
    ========== Ventana de confirmación con el diseño de ByteCare ==========
    Reemplaza a confirm() del navegador. Devuelve una promesa:
        if (!await BC.confirm({ title, message, confirmText, danger: true })) return;
     */
    let dialog = null;

    const icons = {
        danger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>',
        edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>'
    };

    function confirmDialog({
        title = '¿Deseas continuar?',
        message = '',
        confirmText = 'Aceptar',
        cancelText = 'Cancelar',
        danger = false,
        icon = 'info'
    } = {}) {
        if (!dialog) {
            dialog = document.createElement('dialog');
            dialog.className = 'bc-dialog';
            dialog.innerHTML = `
                <form method="dialog" class="bc-dialog-box">
                    <div class="bc-dialog-icon" aria-hidden="true"></div>
                    <h2 class="bc-dialog-title" id="bc-dialog-title"></h2>
                    <p class="bc-dialog-text" id="bc-dialog-text"></p>
                    <div class="bc-dialog-actions">
                        <button class="btn btn-outline" value="cancel" data-cancel></button>
                        <button class="btn" value="ok" data-ok></button>
                    </div>
                </form>
            `;
            dialog.setAttribute('aria-labelledby', 'bc-dialog-title');
            dialog.setAttribute('aria-describedby', 'bc-dialog-text');

            // Clic fuera de la ventana = cancelar
            dialog.addEventListener('click', event => {
                if (event.target === dialog) dialog.close('cancel');
            });

            document.body.appendChild(dialog);
        }

        dialog.classList.toggle('danger', danger);
        dialog.querySelector('.bc-dialog-icon').innerHTML = danger ? icons.danger : (icons[icon] || icons.info);
        dialog.querySelector('.bc-dialog-title').textContent = title;
        dialog.querySelector('.bc-dialog-text').textContent = message;
        dialog.querySelector('[data-cancel]').textContent = cancelText;

        const ok = dialog.querySelector('[data-ok]');
        ok.textContent = confirmText;
        ok.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;

        return new Promise(resolve => {
            dialog.returnValue = '';
            dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
            dialog.showModal();
            // El foco empieza en "Cancelar" para no eliminar algo por accidente
            dialog.querySelector('[data-cancel]').focus();
        });
    }

    /*
    ========== Avisos de los formularios con el diseño de ByteCare ==========
    En lugar de la burbuja del navegador ("Completa este campo", etc.),
    se muestra un texto rojo debajo del campo y el borde del campo en rojo.
    Funciona en todos los formularios del sistema sin configurar nada.
     */
    function fieldMessage(field) {
        const v = field.validity;

        if (v.customError) return field.validationMessage;
        if (v.valueMissing) {
            return field.tagName === 'SELECT' ? 'Selecciona una opción.' : 'Este campo es obligatorio.';
        }
        if (v.badInput) return 'Introduce un número válido.';
        if (v.typeMismatch) {
            return field.type === 'email'
                ? 'Introduce un correo válido, por ejemplo nombre@gmail.com.'
                : 'El formato no es válido.';
        }
        if (v.rangeUnderflow) return `El valor mínimo permitido es ${field.min}.`;
        if (v.rangeOverflow) return `El valor máximo permitido es ${field.max}.`;
        if (v.stepMismatch) {
            return field.step === '0.01' ? 'Usa como máximo dos decimales.' : 'Usa un número entero.';
        }
        if (v.tooLong) return `Máximo ${field.maxLength} caracteres.`;
        if (v.tooShort) return `Mínimo ${field.minLength} caracteres.`;
        if (v.patternMismatch) return field.title || 'El formato no es válido.';

        return field.validationMessage;
    }

    let errorCount = 0;

    function showFieldError(field, message) {
        if (!field.id) field.id = `bc-field-${++errorCount}`;

        const errorId = `${field.id}-error`;
        let error = document.getElementById(errorId);

        if (!error) {
            error = document.createElement('small');
            error.className = 'field-error';
            error.id = errorId;
            error.setAttribute('aria-live', 'polite');

            const container = field.closest('.form-field');

            if (container) {
                container.appendChild(error);
            } else {
                field.insertAdjacentElement('afterend', error);
            }
        }

        error.textContent = message;
        error.hidden = false;
        field.classList.add('is-invalid');
        field.setAttribute('aria-invalid', 'true');
        field.setAttribute('aria-describedby', errorId);
    }

    function clearFieldError(field) {
        const error = document.getElementById(`${field.id}-error`);

        if (error) error.hidden = true;
        field.classList.remove('is-invalid');
        field.removeAttribute('aria-invalid');
    }

    function clearFormErrors(form) {
        if (!form) return;
        form.querySelectorAll('.is-invalid').forEach(clearFieldError);
    }

    let focusPending = false;

    // El navegador avisa que un campo no es válido: se cancela su burbuja y se muestra el aviso propio
    document.addEventListener('invalid', event => {
        const field = event.target;

        event.preventDefault();
        showFieldError(field, fieldMessage(field));

        // Lleva el cursor solo al primer campo con error
        if (!focusPending) {
            focusPending = true;
            field.focus();
            setTimeout(() => { focusPending = false; }, 0);
        }
    }, true);

    // Mientras se corrige, el aviso se actualiza o desaparece
    const refreshField = event => {
        const field = event.target;

        if (!field.classList || !field.classList.contains('is-invalid')) return;

        if (field.validity.valid) {
            clearFieldError(field);
        } else {
            showFieldError(field, fieldMessage(field));
        }
    };

    document.addEventListener('input', refreshField);
    document.addEventListener('change', refreshField);

    // Al limpiar un formulario (Cancelar, después de guardar) se quitan los avisos
    document.addEventListener('reset', event => clearFormErrors(event.target));

    window.BC = {
        confirm: confirmDialog,
        clearFormErrors,
        apiRoot,
        fallbackServices,
        serviceMeta,
        normalize,
        escapeHTML,
        money,
        serviceInfo,
        card,
        request,
        showStatus,
        hideStatus,
        ensureAuth,
        logout
    };
})();