# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [SemVer](https://semver.org/lang/es/).

## [Unreleased]

### Añadido

- Guías de estado del piloto, participación sin cuenta y atribuciones de fuentes y recursos visuales.
- Comprobación de formato documental y coherencia entre versión y CHANGELOG en CI.

### Corregido

- Actualización de locales al cumplir tres horas con la app activa, al regresar del segundo plano o al recuperar la conexión. La petición espera la fuente y conserva la fecha anterior si falla.
- Ubicación actual como primera opción al iniciar; la última zona manual queda como respaldo y se evita mostrar copias offline de otras zonas.
- Enlace de atribución de OpenStreetMap en el mapa.
- Resumen ejecutivo del README y formato de la documentación.
- Validaciones de release alineadas con CI, con publicación limitada a commits integrados en `main`.

## [1.0.0] — 2026-10-17

### Añadido

- Feed por distancia de farmacias, botillerías, librerías, almacenes/minimarkets y ferreterías en Calama, La Serena y Coquimbo.
- Reportes comunitarios "Último Cumpita" con caducidad de 1 h y geofencing de 300 m; detección pasiva por GPS.
- Farmacias de turno oficiales (MINSAL + mifarmaciadeturno.cl), incluida la conurbación La Serena–Coquimbo.
- Micro-tags (hielo, tarjeta, cartulinas, fotocopias, pan, carbón…), favoritos, ranking y fichas compartibles.
- Mapa con rutas, push "en camino" y aviso diario de turnos.
- Panel admin: sugerencias, horarios y locales dados de baja.
- PWA instalable con modo offline, tema nocturno, wizard de bienvenida y buscador instantáneo.
