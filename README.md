# ByteCare

Sistema web de soporte técnico freelance: catálogo de servicios, registro de clientes, cotizaciones con cálculos automáticos y reportes filtrables con exportación a CSV.

Proyecto del curso **Desarrollo de Software V**.

- **Sistema en línea:** https://bytecare.infinityfreeapp.com
- **Portada del proyecto (GitHub Pages):** se publica desde este repositorio.

## ¿Por qué el sistema no corre en GitHub Pages?

GitHub Pages solo publica archivos estáticos (HTML, CSS y JavaScript). No ejecuta PHP ni tiene MySQL. Por eso:

| Dónde | Qué hay |
|---|---|
| **InfinityFree** | El sistema completo funcionando (PHP + MySQL). |
| **GitHub** | El código fuente y el script de la base de datos. |
| **GitHub Pages** | Una portada que explica el proyecto y enlaza al sistema. |

## Estructura

```
ByteCare/
├── index.html            Portada para GitHub Pages
├── README.md
├── database/
│   └── ByteCare.sql      Estructura de la base de datos y datos de prueba
└── sistema/              Lo que se sube a htdocs en InfinityFree
    ├── index.html, servicios.html, nosotros.html, acceso.html
    ├── clientes.html, servicios-admin.html, cotizacion.html, reportes.html
    ├── css/styles.css
    ├── js/               Lógica de cada pantalla
    ├── img/
    └── api/              API en PHP (PDO, sesiones)
        ├── bootstrap.php
        ├── config.example.php   Plantilla de credenciales
        └── ...
```

## Base de datos

Cuatro tablas en MySQL (MariaDB):

- **clientes**: nombre, correo (único), teléfono, fecha de registro.
- **servicios**: nombre y precio (no negativo).
- **cotizaciones**: código único, cliente, fecha, subtotal, impuesto y total.
- **detalle_cotizacion**: servicio, cantidad, precio unitario aplicado e importe.

Reglas principales:

- Cada cotización pertenece a un cliente y cada línea a un servicio (claves foráneas).
- Al eliminar una cotización se eliminan sus líneas (`ON DELETE CASCADE`).
- Impuesto del 8 % sobre el subtotal, redondeado a dos decimales.
- El precio se guarda en cada línea, para que las cotizaciones antiguas no cambien.

## Instalación

1. Crear una base de datos MySQL y ejecutar `database/ByteCare.sql` en phpMyAdmin.
2. En `sistema/api/`, copiar `config.example.php` como `config.php` y completar los datos de MySQL y la contraseña del administrador (mínimo 8 caracteres).
3. Subir el **contenido** de la carpeta `sistema/` a `htdocs` del hosting.
4. Abrir `api/estado.php` para comprobar la conexión.

> ⚠️ `api/config.php` contiene contraseñas y **nunca** se sube a GitHub (está en `.gitignore`).

## Funciones

- Catálogo público de servicios.
- Panel de administrador con inicio de sesión.
- CRUD de clientes con validaciones (nombre, correo y teléfono únicos).
- CRUD de servicios.
- Cotizaciones con subtotal, impuesto (8 %) y total calculados automáticamente.
- Reportes con filtros y exportación a CSV.
- Confirmaciones antes de editar o eliminar.

## Tecnologías

HTML · CSS · JavaScript · PHP (PDO) · MySQL / MariaDB · InfinityFree

## Equipo

| Integrante | Responsabilidad |
|---|---|
| Ashley De La Cruz | Diseño, navegación y módulo de clientes |
| Eyder Marchena | Base de datos, conexión y módulo de servicios |
| Eduardo Marchena | Cotizaciones, cálculos, reportes y exportación CSV |
