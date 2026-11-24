# Puertos, bases de datos y rutas

## Servicios

| Servicio | Puerto | Base de datos |
|---|---|---|
| ms-gateway | 9000 / 9090 | — |
| ms-usuario | 9001 | `ridertapia_usuarios` |
| ms-cliente | 9002 | `ridertapia_clientes` |
| ms-soporte | 9003 | `ridertapia_soporte` |
| ms-reportes | 9004 | `ridertapia_reportes` |
| ms-productos | 9005 | `ridertapia_productos` |
| ms-pedidos | 9006 | `ridertapia_pedidos` |
| ms-pagos | 9007 | `ridertapia_pagos` |
| ms-inventario | 9008 | `ridertapia_inventario` |
| ms-carrito | 9009 | `ridertapia_carrito` |
| ms-servicio-tecnico | 9015 | `ridertapia_servicio_tecnico` |
| ms-proveedores | 9011 | `ridertapia_proveedores` |

Credenciales de MySQL: variables `DB_USER` (por defecto `root`) y `DB_PASSWORD` (por defecto vacía).

## Rutas del gateway

| Servicio | Rutas (`/api/v1/...`) |
|---|---|
| ms-usuario | `usuarios/**` |
| ms-cliente | `clientes/**` |
| ms-soporte | `garantias/**`, `devoluciones/**`, `contactos/**`, `seguimientos/**`, `soporte/**` |
| ms-reportes | `reportes/**`, `documentos/**` |
| ms-productos | `productos/**`, `categorias/**`, `marcas/**`, `variantes/**`, `imagenes/**`, `especificaciones/**`, `compatibilidades/**`, `ofertas/**`, `resenas/**`, `avisos-stock/**`, `cupones/**` |
| ms-pedidos | `pedidos/**`, `detalles/**`, `historial-estados/**`, `boletas/**`, `facturas/**`, `notificaciones/**`, `visitantes/**` |
| ms-pagos | `pagos-webpay/**`, `pagos-transferencia/**`, `pagos-presenciales/**`, `cierres-caja/**` |
| ms-inventario | `items-inventario/**`, `movimientos/**`, `ingresos/**`, `ajustes/**`, `alertas-stock/**`, `tomas-inventario/**`, `detalles-conteo/**`, `cargas-masivas/**`, `errores-carga/**` |
| ms-carrito | `carritos/**`, `items-carrito/**` |
| ms-servicio-tecnico | `tipos-servicio/**`, `bicicletas/**`, `solicitudes-servicio/**`, `fotos-solicitud/**`, `ordenes-trabajo/**`, `historial-estados-orden/**`, `repuestos-utilizados/**`, `notificaciones-taller/**`, `calificaciones-servicio/**` |
| ms-proveedores | `proveedores/**`, `productos-proveedor/**`, `ordenes-compra/**`, `detalles-orden-compra/**`, `recepciones-compra/**`, `detalles-recepcion/**` |

CORS habilitado para `http://localhost:5173` y `http://127.0.0.1:5173` (frontend React).

## Seguridad (JWT)

- `POST /api/v1/usuarios/login` devuelve `{ token, expiraEn, usuario }`. El token (HS256, 8 horas) lleva `sub` = email, `rut` y `rol`.
- Cada petición protegida envía `Authorization: Bearer <token>`. El gateway lo valida con Spring Security antes de enrutar.
- El secreto se define con la variable `JWT_SECRETO` (mínimo 32 caracteres), igual en ms-usuario y ms-gateway. Si no existe, se usa el de desarrollo.
- El gateway envía a los microservicios `X-Usuario-Rut` y `X-Usuario-Rol` sacados del token (las que mande el navegador se descartan). ms-usuario las usa para que solo un ADMIN asigne roles.

| Acceso | Rutas (`/api/v1/...`) |
|---|---|
| Público | `POST usuarios`, `POST usuarios/login`, `POST usuarios/recuperar-password`, `GET usuarios/buscar`; `GET` del catálogo (`productos`, `categorias`, `marcas`, `variantes`, `imagenes`, `especificaciones`, `ofertas`, `resenas`, `cupones`, `items-inventario`); compra como invitado (`POST visitantes`, `pedidos`, `detalles`, `historial-estados`, `movimientos`, pagos; `PUT items-inventario/{id}`; `carritos/**`, `items-carrito/**`); lectura de un pedido (`GET pedidos/{id}` y sus detalles, historial, avisos y pagos por `idPedido`) |
| Con sesión, solo su RUT (o ADMIN) | `GET/PUT usuarios/{rut}`, `GET/PUT clientes/{rut}`, `GET pedidos/cliente/{rut}` |
| Con sesión (CLIENTE o ADMIN) | `POST clientes`, `PUT pedidos/{id}`, `POST/PUT notificaciones`, `PUT` pagos |
| Solo ADMIN | Todo lo demás: listas de usuarios, clientes, pedidos y movimientos, `PATCH usuarios/{rut}/estado`, escrituras del catálogo y subida de imágenes, reportes, proveedores, `DELETE` |

Respuestas: sin token o con token vencido/adulterado → `401 { "mensaje": "Debes iniciar sesión." }`; rol sin permiso → `403 { "mensaje": "No tienes permiso para esta acción." }`.

La seguridad vive en el gateway: los puertos de cada microservicio (9001-9015) no deben exponerse fuera del equipo.

## Comunicación entre servicios

| Origen | Destino | Endpoint | Propiedad |
|---|---|---|---|
| ms-cliente | ms-usuario | `GET /api/v1/usuarios/{rut}` | `usuario.service.url` |
| ms-soporte | ms-usuario | `GET /api/v1/usuarios/{rut}` | `usuario.service.url` |
| ms-reportes | ms-pedidos | `GET /api/v1/pedidos`, `GET /api/v1/detalles` | `pedidos.service.url` |
| ms-inventario | ms-productos | `GET /api/v1/variantes/{id}` | `ms.productos.variantes-url` |
| ms-pagos | ms-pedidos | `GET /api/v1/pedidos/{id}` | `ms.pedidos.url` |
| ms-pedidos | ms-cliente | `GET /api/v1/clientes/{rut}` | `ms.clientes.url` |
| ms-carrito | ms-productos | `GET /api/v1/variantes/{id}`, `GET /api/v1/cupones/codigo/{codigo}` | `ms.productos.variantes-url`, `ms.productos.cupones-url` |
| ms-carrito | ms-inventario | `GET /api/v1/items-inventario/idVariante/{id}` | `ms.inventario.url` |
| ms-carrito | ms-cliente | `GET /api/v1/clientes/{rut}` | `ms.clientes.url` |
| ms-servicio-tecnico | ms-cliente | `GET /api/v1/clientes/{rut}` | `ms.clientes.url` |
| ms-servicio-tecnico | ms-inventario | `GET /api/v1/items-inventario/idVariante/{id}`, `PUT /api/v1/items-inventario/{id}`, `POST /api/v1/movimientos` | `ms.inventario.items-url`, `ms.inventario.movimientos-url` |
| ms-proveedores | ms-productos | `GET /api/v1/variantes/{id}` | `ms.productos.variantes-url` |
| ms-proveedores | ms-inventario | `GET /api/v1/items-inventario/idVariante/{id}`, `PUT /api/v1/items-inventario/{id}`, `POST /api/v1/ingresos` | `ms.inventario.items-url`, `ms.inventario.ingresos-url` |

## Orden de inicio

1. ms-usuario
2. ms-cliente
3. ms-productos
4. ms-inventario
5. ms-pedidos
6. ms-pagos
7. ms-carrito
8. ms-proveedores
9. ms-servicio-tecnico
10. ms-soporte
11. ms-reportes
12. ms-gateway
