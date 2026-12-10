# Burkina Quiz

Aplicación web de tipo *quiz* multijugador/interactivo con frontend en **Angular** y servidor **Node.js** (`server.js`), preparada para contenerización con **Docker** y despliegue automatizado.

## Características principales (según estructura del proyecto)

- **Flujo de partida**: inicio (`home`), sala de espera (`lobby`), partida en curso (`game`), revelación de respuestas (`reveal`), marcador (`scoreboard`) y pantalla de resultados (`results`).
- **Gestión de jugadores y feedback**: modal de jugadores (`players-modal`), diálogos de confirmación (`confirm`), notificaciones (`toast`), efectos de sonido (`sound.service.ts`) e iconos personalizados (`icon.component.ts`).
- **Administración**: acceso (`admin-login.component.ts`), panel de administración (`admin-panel.component.ts`) y script auxiliar para asignar permisos de administrador (`scripts/set-admin.js`).
- **Soporte PWA**: manifiesto web (`src/assets/manifest.webmanifest`), *service worker* (`src/assets/sw.js`) y utilidad de instalación (`src/app/pwa-install.ts`).
- **Persistencia y utilidades de datos**: gestión de base de datos (`db.js`) y script de población inicial (`scripts/seed-db.js`).
- **Despliegue y automatización**: `Dockerfile`, `docker-compose.yml`, `deploy.sh` y receptor de *webhooks* (`webhook-receiver.js`).
