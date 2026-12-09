# ADR-0010: Login en el gateway con usuarios semilla (simplificación del MVP)

- **Estado:** Aceptada
- **Fecha:** 08/12/2026
- **Autor:** I1

## Contexto

El MVP se construye en 3 horas. Hace falta autenticación por rol para mostrar cada pantalla, pero un servicio de identidad completo (registro, recuperación de contraseña, MFA, KYC) no es parte de ninguna HU.

## Decisión

- El **gateway** hace el login contra una lista fija de usuarios semilla (`USUARIOS_DEMO` en `@neolend/shared`): uno por rol, uno por cada perfil de la demo y uno por cada fondo de inversión, todos con `uuid` fijo.
- Emite un **JWT** (HS256) y, en cada pedido, lo valida y reenvía `X-User-Id`, `X-User-Rol`, `X-User-Email` y `X-Fondo-Id`. Borra esas cabeceras si vienen del cliente.
- Los servicios confían en esas cabeceras y protegen sus rutas con `requireRoles`.
- El gateway responde 404 a cualquier ruta `/internal/*`.

## Alternativas consideradas

- **Keycloak u otro proveedor OIDC:** es lo que corresponde en producción, pero suma un contenedor y configuración que no aportan a ninguna HU.
- **Sin autenticación:** no permitiría mostrar las restricciones por rol (inversionista que ve solo su fondo, regulador, ADMIN).

## Consecuencias

- ✅ Login por rol funcionando desde el minuto uno; ids fijos que todos los servicios conocen.
- ✅ Un solo lugar valida el token.
- ❌ **No es apto para producción:** contraseñas en el código y sin registro de usuarios. En producción se reemplaza por un proveedor OIDC y el gateway valida sus tokens, sin cambiar los servicios.
- ❌ Los servicios confían en las cabeceras: solo es seguro si únicamente el gateway puede llegar a ellos (red privada).
