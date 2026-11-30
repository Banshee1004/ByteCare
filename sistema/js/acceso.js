document.addEventListener('DOMContentLoaded', async () => {
    const form = document.getElementById('login-form');
    const status = document.getElementById('login-status');
    const button = document.getElementById('login-button');

    if (!form) return;

    try {
        const session = await BC.request('sesion.php');

        if (session.authenticated) {
            location.replace('clientes.html');
            return;
        }
    } catch (_) {
        // Muestra el formulario; el error de API se explica al enviar.
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();

        BC.hideStatus(status);
        button.disabled = true;
        button.textContent = 'Verificando…';

        const data = Object.fromEntries(new FormData(form).entries());

        try {
            await BC.request('auth.php', {
                method: 'POST',
                body: JSON.stringify(data)
            });

            const params = new URLSearchParams(location.search);
            const next = params.get('next') || 'clientes.html';

            const allowed = [
                'clientes.html',
                'servicios-admin.html',
                'cotizacion.html',
                'reportes.html'
            ];

            location.href = allowed.includes(next)
                ? next
                : 'clientes.html';
        } catch (error) {
            BC.showStatus(status, error.message, 'error');
        } finally {
            button.disabled = false;
            button.innerHTML = 'Entrar al panel <span class="arrow">→</span>';
        }
    });
});