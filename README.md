# Plataforma Comercial IoT · Control, Monitoreo y Administración (4.3)

## Gemelo digital del montacargas

El gemelo digital de CONTROL representa el montacargas con ID `1`. `assets/js/config.js` configura HTTPS en `vehiculo-iot-ingrid.duckdns.org` y WSS en `/ws/vehicles/1`.

### Contratos de control observados en el código local

| Método y ruta | Entrada observada | Uso en el gemelo |
| --- | --- | --- |
| `GET /health`, `GET /health/database` | Sin cuerpo | Diagnósticos separados de API y RDS. |
| `GET /vehicles/{vehicle_id}/commands` | ID de vehículo en ruta | Obtener el catálogo activo y resolver el ID y código reales de `DETENER`. |
| `GET /vehicles/{vehicle_id}/state` | ID de vehículo en ruta | Consultar el último estado al reconectar. |
| `GET /vehicles/{vehicle_id}/history` | ID de vehículo en ruta | Consultar registros recientes. |
| `POST /vehicles/{vehicle_id}/movements` | `{"command_id": <entero positivo>}` | La copia local registra estado e historial y publica `movement` después del commit. |
| `POST /vehicles/{vehicle_id}/demos/{demo_id}/run` | IDs en ruta, sin cuerpo | La copia local emite eventos WSS y actualiza el estado. La simulación DEMO del gemelo debe ejecutarse localmente. |
| WSS `/ws/vehicles/{vehicle_id}` | ID en ruta y comprobación de origen en la copia local | Recibir `initial_state` y eventos de la unidad seleccionada. La autorización del canal desplegado queda por verificar. |

El cliente `assets/js/api.js` adjunta un token Bearer de la sesión cuando existe. El OpenAPI desplegado declara `/control-state` y no declara seguridad para `POST /vehicles/{vehicle_id}/movements`. La autorización efectiva debe verificarse con la unidad identificada y el equipo desconectado, incluido el canal WSS.

Swagger, GitHub Pages, `/health` y `/health/database` respondieron por HTTPS. Los dos diagnósticos indicaron `available`. El catálogo publicado de la unidad `1` contiene 16 comandos activos, entre ellos `DETENER` (`id_comando: 9`, `codigo: 9`), `SUBIR_HORQUILLAS` (`5`, `5`) y `BAJAR_HORQUILLAS` (`6`, `6`).

<details>
<summary>Inventario de las 48 operaciones REST declaradas en el despliegue 4.3.0</summary>

Los tipos de cuerpo remiten a `components.schemas` en el [OpenAPI desplegado](https://vehiculo-iot-ingrid.duckdns.org/openapi.json). La columna de autenticación refleja la declaración OpenAPI. Falta identificar el subconjunto de 21 operaciones citado por la consigna.

| Método | Ruta | Esquema JSON | Autenticación declarada |
| --- | --- | --- | --- |
| GET | `/health` | Sin cuerpo declarado | Sin declarar |
| GET | `/health/database` | Sin cuerpo declarado | Sin declarar |
| GET | `/health/debug` | Sin cuerpo declarado | Sin declarar |
| POST | `/auth/login` | `LoginRequest` | Sin declarar |
| POST | `/auth/logout` | Sin cuerpo declarado | Bearer |
| GET | `/auth/me` | Sin cuerpo declarado | Bearer |
| GET | `/models` | Sin cuerpo declarado | Sin declarar |
| POST | `/models` | `ModelCreate` | Bearer |
| GET | `/models/{model_id}` | Sin cuerpo declarado | Sin declarar |
| PUT | `/models/{model_id}` | `ModelUpdate` | Bearer |
| GET | `/models/{model_id}/capabilities` | Sin cuerpo declarado | Sin declarar |
| GET | `/admin/units` | Sin cuerpo declarado | Bearer |
| POST | `/admin/units` | `UnitCreate` | Bearer |
| PUT | `/admin/units/{vehicle_id}/assignment` | `UnitAssignment` | Bearer |
| PUT | `/admin/units/{vehicle_id}/support` | `UnitSupportToggle` | Bearer |
| GET | `/admin/clients` | Sin cuerpo declarado | Bearer |
| POST | `/admin/clients` | `ClientCreate` | Bearer |
| PUT | `/admin/clients/{client_id}` | `ClientUpdate` | Bearer |
| GET | `/user/vehicles` | Sin cuerpo declarado | Bearer |
| GET | `/guest/catalog` | Sin cuerpo declarado | Sin declarar |
| POST | `/guest/sessions` | `GuestSessionRequest` | Sin declarar |
| GET | `/guest/sessions/{token}/status` | Sin cuerpo declarado | Sin declarar |
| POST | `/guest/sessions/{token}/release` | Sin cuerpo declarado | Sin declarar |
| GET | `/admin/audit-logs` | Sin cuerpo declarado | Bearer |
| GET | `/vehicles` | Sin cuerpo declarado | Sin declarar |
| POST | `/vehicles` | `VehicleCreate` | Sin declarar |
| GET | `/vehicles/{vehicle_id}` | Sin cuerpo declarado | Sin declarar |
| POST | `/vehicles/{vehicle_id}` | Sin cuerpo declarado | Sin declarar |
| POST | `/vehicles/{vehicle_id}/update` | `VehicleUpdate` | Sin declarar |
| GET | `/vehicles/{vehicle_id}/commands` | Sin cuerpo declarado | Sin declarar |
| POST | `/vehicles/{vehicle_id}/commands` | `CommandCreate` | Sin declarar |
| POST | `/vehicles/{vehicle_id}/commands/{command_id}/update` | `CommandUpdate` | Bearer |
| POST | `/vehicles/{vehicle_id}/commands/{command_id}/enabled` | `CommandEnabled` | Bearer |
| POST | `/vehicles/{vehicle_id}/commands/{command_id}` | Sin cuerpo declarado | Sin declarar |
| GET | `/vehicles/{vehicle_id}/state` | Sin cuerpo declarado | Sin declarar |
| GET | `/vehicles/{vehicle_id}/history` | Sin cuerpo declarado | Sin declarar |
| POST | `/vehicles/{vehicle_id}/movements` | `MovementRequest` | Sin declarar |
| POST | `/vehicles/{vehicle_id}/control-state` | `ControlStateRequest` | Sin declarar |
| POST | `/vehicles/{vehicle_id}/demos/{demo_id}/run` | Sin cuerpo declarado | Sin declarar |
| GET | `/vehicles/{vehicle_id}/demos` | Sin cuerpo declarado | Sin declarar |
| POST | `/vehicles/{vehicle_id}/demos` | `DemoCreate` | Sin declarar |
| POST | `/vehicles/{vehicle_id}/demos/{demo_id}/update` | `DemoUpdate` | Sin declarar |
| POST | `/vehicles/{vehicle_id}/demos/{demo_id}` | Sin cuerpo declarado | Sin declarar |
| GET | `/vehicles/{vehicle_id}/demos/{demo_id}/movements` | Sin cuerpo declarado | Sin declarar |
| POST | `/vehicles/{vehicle_id}/demos/{demo_id}/movements` | `DemoMovementCreate` | Sin declarar |
| POST | `/vehicles/{vehicle_id}/demos/{demo_id}/movements/{movement_id}/update` | `DemoMovementUpdate` | Sin declarar |
| POST | `/vehicles/{vehicle_id}/demos/{demo_id}/movements/{movement_id}` | Sin cuerpo declarado | Sin declarar |
| GET | `/ws/info` | Sin cuerpo declarado | Sin declarar |

</details>

En el backend local, `movement` de origen `MANUAL` contiene `id_vehiculo`, `id_comando`, `codigo`, `comando`, `conectado` y `timestamp`. Acredita el registro de un comando en el servidor. El mensaje carece de duración, confirmación física y ángulos medidos. Los eventos `movement` de origen `DEMO` sí incluyen `duracion_ms` y `pausa_ms`. El `initial_state` de la reconexión debe tratarse como una consulta de estado y nunca reproducirse como una orden.

### Referencias físicas pendientes

La [ficha comercial](https://articulo.mercadolibre.com.mx/MLM-4084893918-164-carretilla-elevadora-rc-de-aleacion-10-canales-_JM) identifica el modelo como montacargas RC de aleación a escala nominal 1:64, de 10 canales. Para reproducir la unidad IoT se requieren fotografías a escala y medidas del equipo adquirido, incluidos sus accesorios y modificaciones. Registrar longitudes en metros y calcular el error como `100 × |virtual − físico| / físico`.

`assets/js/twin-model.js` construye el modelo preliminar en Three.js. Usa las referencias aportadas para reproducir la carrocería amarilla, el protector superior plateado, el mástil negro y el carro metálico. La raíz establece metros, Y hacia arriba y +Z hacia el frente. El chasis contiene las ruedas independientes, la cabina y el mástil. El carro se desliza verticalmente y lleva las horquillas como hijas. `setForkHeight(metros)` admite un desplazamiento visual de 0 a 0.018 m desde la pose inicial. Ese recorrido es provisional. La posición de los ejes, la dirección, las cotas parciales y las modificaciones IoT quedan por verificar con el equipo físico.

| Elemento | Medida física (m) | Medida virtual (m) | Error relativo (%) |
| --- | --- | --- | --- |
| Longitud, ancho y altura totales | Pendiente. Ficha comercial: 0.118 × 0.038 × 0.065 | 0.118 × 0.038 × 0.065 en reposo | Pendiente |
| Diámetro de ruedas, distancia entre ejes y ancho de vía | Pendiente | Pendiente | Pendiente |
| Cabina, mástil, longitud y separación de horquillas | Pendiente | Pendiente | Pendiente |
| Altura mínima y máxima de las horquillas respecto al suelo | Pendiente | Pendiente | Pendiente |

Validar primero geometría, pivotes, ejes, pose inicial y límites con la unidad física. Las comprobaciones de movimiento y STOP con cliente WSS independiente quedan pendientes de confirmar que el hardware se encuentra desconectado. Para las pruebas físicas posteriores se requieren autorización docente, parada local y watchdog verificado.

### Visualización y diagnóstico de la unidad 1

Abre **Gemelo digital** desde CONTROL. El visor muestra al inicio el estado de la API, WSS y RDS y se conecta al canal de la unidad 1. Gestos, giroscopio y voz se abren desde sus accesos en CONTROL.

El visor abre WSS para la unidad `1`. Los mandos quedan disponibles cuando la sesión de CONTROL tiene acceso a la unidad y el canal está conectado. El teclado y los botones de conducción usan el endpoint `control-state` con una concesión de 650 ms. Las horquillas, Luces, Sonido y DETENER usan el catálogo activo de movimientos. Las horquillas tienen una parada programada de 650 ms después de que la API acepta la orden. El foco y el indicador de sonido se representan como activos al abrir. Los botones cambian su estado estimado después de que REST acepta la orden. La pérdida de foco solicita parar la maniobra activa. La pérdida de WSS bloquea los mandos y solicita parar una maniobra activa. Si una orden o parada falla, el visor bloquea los mandos hasta reconectar.

El modelo anima los pulsos iniciados desde el visor tras la aceptación de REST, con la etiqueta **estimado por REST**. También visualiza eventos WSS vigentes con duración explícita. Los movimientos manuales recibidos por WSS sin duración usan un pulso visual estimado de 600 ms. DETENER interrumpe la animación. La pose y la elevación siguen siendo estimadas.

La comprobación externa obtuvo HTTP 200 para salud, RDS, catálogo y estado. Un cliente WSS independiente recibió `initial_state` sin transmitir mensajes. Siguen pendientes las pruebas con hardware confirmado como desconectado, el contraste de cada movimiento y STOP con eventos reales y la verificación de voz con el servicio configurado, cámara y giroscopio en sus dispositivos.

Aplicación web integral multiusuario para la gestión comercial, operación, telemetría y demostración de vehículos IoT conectados a Amazon Web Services (AWS EC2 y Amazon RDS MySQL).

**Desarrollado por:** Ingrid Hernández Gómez · 2026  
**Publicación en GitHub Pages:** [https://ingriis.github.io/control-iot/](https://ingriis.github.io/control-iot/)  
**Documentación Swagger Backend:** `https://vehiculo-iot-ingrid.duckdns.org/docs`

---

## 1. Arquitectura General del Sistema

La solución integra tres módulos en un único frontend responsivo (Mobile First):

```mermaid
flowchart TD
    subgraph Frontend ["Frontend Web (GitHub Pages / Bootstrap 5 + JS ES6+)"]
        C["1. CONTROL (4.1)<br>Joysticks independientes, horquillas, luces, sonido, demos y DETENER"]
        M["2. MONITOREO (4.2)<br>Último estado, historial de 10 y telemetría"]
        A["3. ADMINISTRACIÓN (4.3)<br>Dashboard, Modelos, Unidades, Clientes, Editor Demos, Invitados y Auditoría"]
    end

    subgraph Backend ["Backend AWS EC2 (FastAPI + Python)"]
        API["REST API (HTTPS)<br>30+ Endpoints con RBAC y anti-IDOR"]
        WSS["WebSocket WSS (/ws/vehicles/:id)<br>Transmisión y canal exclusivo por unidad"]
    end

    subgraph Database ["Amazon RDS (MySQL 8.0)"]
        RDS[("Tablas relacionales + 21 Stored Procedures<br>vehiculos, comandos, estados, historial, demos,<br>usuarios, modelos_vehiculo, sesiones_invitado, auditoria")]
    end

    subgraph Hardware ["Dispositivo Físico IoT"]
        ESP["ESP8266 / ESP32<br>Montacargas Arcade & Sensores"]
    end

    C -->|Fetch HTTPS / WSS| Backend
    M -->|Fetch HTTPS / WSS| Backend
    A -->|Fetch HTTPS / Auth Bearer| Backend
    Backend -->|SQLAlchemy / PyMySQL| RDS
    Backend <-->|WSS / JSON| ESP
```

---

## 2. Matriz de Roles y Reglas de Negocio (RBAC)

| Módulo / Función | ADMINISTRADOR (Empresa) | USUARIO (Comprador) | INVITADO (Prospecto) |
|---|:---:|:---:|:---:|
| **Dashboard y KPIs Comerciales** |  Total | ❌ Denegado | ❌ Denegado |
| **Catálogo de Modelos (CRUD)** |  Total | 👁️ Solo lectura | 👁️ Solo lectura |
| **Inventario de Unidades Físicas** |  Total (Altas y Renombrar) | ❌ Denegado | ❌ Denegado |
| **Asignación de Comprador / Estado** |  Total | ❌ Denegado | ❌ Denegado |
| **Bitácora de Auditoría** |  Consulta | ❌ Denegado | ❌ Denegado |
| **Módulo «Mis Vehículos»** | 👁️ Todos |  Solo propias | ❌ Denegado |
| **Operación en CONTROL** | ⚠️ Requiere soporte en vendidas |  Solo unidades propias | ⚠️ Limitado a unidad de exhibición |
| **Lectura en MONITOREO** |  Auditoría |  Solo unidades propias | ❌ Denegado |
| **Editor de DEMOS** |  Total (Fábrica y Soporte) |  Creación y edición (Propias) | ❌ Denegado |
| **Prueba de Exhibición con Reserva** | 👁️ Monitoreo | ❌ (Usa sus unidades) |  Reserva exclusiva temporal (3 min) |

> **Aislamiento por Recurso (Anti-BOLA/IDOR):** FastAPI valida en cada petición que el `id_usuario` autenticado coincida con el `propietario_id` de la unidad física solicitada. Si se altera el `vehicle_id` desde DevTools o Postman, el backend responde con **`403 Forbidden`**.

### Funcionamiento actualizado de los módulos

- **Control manual:** los joysticks de avance/retroceso y dirección funcionan de forma independiente. En computadora, las flechas o `WASD` manejan las palancas sin tener que enfocarlas; mantener una tecla de avance junto con una de dirección produce un giro combinado. La interfaz conserva la animación mientras se mantiene pulsado el control y detiene la acción al soltarlo. Las horquillas, luces y sonido mantienen sus controles separados.
- **Comandos combinados para demos:** el editor incluye `AVANZAR + IZQUIERDA`, `AVANZAR + DERECHA`, `RETROCEDER + IZQUIERDA` y `RETROCEDER + DERECHA`. Se guardan como comandos propios del vehículo para que la demo ejecute la combinación seleccionada.
- **Editor de demos:** permite crear demos y modificar las existentes. Se pueden cambiar el comando, la duración, la pausa y el orden de cada paso, además de agregar o quitar pasos. Los movimientos manuales no se incorporan a la secuencia de una demo.
- **Duraciones:** los pasos de movimiento aceptan de `200` a `10000 ms`, en incrementos de `100 ms`. El comando `DETENER` también acepta `0 ms`. La pausa entre pasos acepta de `0` a `5000 ms`.
- **Permisos de comandos:** cuando el administrador deshabilita un comando para una unidad, el comprador ve el control deshabilitado y no puede enviar esa acción.
- **Sesiones de invitado:** el control se habilita después de obtener una reserva exclusiva de la unidad de exhibición. La reserva dura tres minutos; al terminar la sesión, el frontend solicita detener/apagar la unidad.
- **Administración comercial:** el código único de modelo se genera automáticamente. Los modelos y clientes existentes se pueden editar; el estado del modelo o la cuenta se cambia desde su formulario de edición. Al agregar un modelo, las opciones disponibles en Inventario se actualizan sin recargar la página.
- **Entrada de texto en móviles:** los campos abren un editor enfocado con el nombre del dato que se está editando para facilitar la escritura con el teclado móvil y volver al formulario al terminar.
- **Diseño responsivo:** el Editor de Demos se adapta a escritorio, tableta y teléfono, y el panel «Mis Vehículos» ajusta el selector, el estado de conexión y el acceso a Control a pantallas estrechas.

---

## 3. Diagrama Entidad-Relación y Migraciones SQL

```mermaid
erDiagram
    USUARIOS ||--o{ VEHICULOS : "posee (propietario_id)"
    USUARIOS ||--o{ DEMOS : "crea (privadas)"
    USUARIOS ||--o{ AUDITORIA : "registra acción"
    MODELOS_VEHICULO ||--o{ VEHICULOS : "instancia física (id_modelo)"
    MODELOS_VEHICULO ||--o{ MODELOS_COMANDOS : "define capacidades"
    MODELOS_VEHICULO ||--o{ DEMOS : "compatible con"
    VEHICULOS ||--o{ COMANDOS : "comandos habilitados"
    VEHICULOS ||--o| ESTADOS : "estado reportado"
    VEHICULOS ||--o{ HISTORIAL : "persistencia de 10"
    VEHICULOS ||--o{ SESIONES_INVITADO : "reserva exclusiva"
    VEHICULOS ||--o{ DEMOS : "demos asociadas"
    DEMOS ||--o{ DEMO_MOVIMIENTOS : "secuencia ordenada"
    COMANDOS ||--o{ DEMO_MOVIMIENTOS : "ejecuta en paso"
    COMANDOS ||--o{ HISTORIAL : "registrado en"
```

### Scripts de Migración Versionados (en `work/.../migrations/`):
* `001_initial_backup_verification.sql`: Validación previa de registros y procedimiento de respaldo `mysqldump`.
* `002_migration_up_v3.sql`: DDL incremental para crear `usuarios`, `modelos_vehiculo`, `modelos_comandos`, `sesiones_invitado`, `auditoria` y extender `vehiculos` y `demos` de forma no destructiva.
* `003_migration_down_v3.sql`: Plan de reversión seguro para entornos de prueba.

> **Advertencia de MySQL:** En MySQL, cualquier sentencia DDL realiza un **commit implícito**, por lo que no es posible confiar en un `ROLLBACK` transaccional si falla un `ALTER TABLE`.

---

## 4. Indicadores de Conectividad Independientes

La barra superior muestra tres comprobaciones de red independientes:
1. **WebSocket WSS · navegador:** Indica si el cliente web mantiene la conexión activa en tiempo real (`online`, `reconnecting` o `disconnected`). *No certifica que el microcontrolador físico esté encendido.*
2. **Servidor AWS · API:** Consulta periódica a `/health` (`available` o `unavailable`).
3. **Amazon RDS:** Consulta a `/health/database` que ejecuta un `SELECT 1` directo en la base de datos MySQL en AWS (`disponible`, `no disponible` o `sin verificar`).

---

## 5. Matriz de Casos de Prueba (P01 – P17)

| Código | Prueba | Rol Evaluado | Resultado Esperado | Clasificación |
|---|---|---|---|:---:|
| **P01** | Login de Administrador | Administrador | Genera token Bearer, muestra menú comercial y oculta opciones de invitado | **Correcto** |
| **P02** | Alta de nueva unidad física | Administrador | Valida modelo comercial, número de serie único y persiste en RDS | **Correcto** |
| **P03** | Alta de cliente comprador | Administrador | Guarda usuario con contraseña hasheada y rol `USUARIO` | **Correcto** |
| **P04** | Asignación comercial de unidad | Administrador | Asigna vehículo a comprador, cambia estado y registra en auditoría | **Correcto** |
| **P05** | Aislamiento de comprador | Usuario | Usuario solo visualiza sus unidades en el selector «Mis vehículos» | **Correcto** |
| **P06** | Control manual de movimientos | Usuario | Envío de comandos al vehículo propio y acuse de aceptación | **Correcto** |
| **P07** | Telemetría WSS en tiempo real | Usuario | Eventos de movimiento recibidos instantáneamente por WebSocket | **Correcto** |
| **P08** | Historial limitado a 10 | Usuario | Monitoreo conserva únicamente los diez movimientos más recientes | **Correcto** |
| **P09** | Editor de DEMO persistente | Usuario | Crea una demo o edita sus datos y pasos (comando, duración, pausa y orden) en RDS vía API | **Correcto** |
| **P10** | Ejecución y DETENER de DEMO | Usuario | Ejecuta la secuencia y permite que el paso `DETENER` tenga duración de `0 ms` | **Correcto** |
| **P11** | Prueba de Invitado | Invitado | Catálogo público y solicitud de sesión de 3 minutos | **Correcto** |
| **P12** | Rechazo de acceso a Invitado | Invitado | Intento de consultar endpoints administrativos devuelve `401`/`403` | **Correcto** |
| **P13** | Rechazo de vehículo ajeno | Usuario | Envío de comando a vehículo no asignado devuelve `403 Forbidden` | **Correcto** |
| **P14** | Exclusividad de control | Invitado / Usuario | Segunda sesión simultánea en unidad de exhibición recibe `409 Conflict` | **Correcto** |
| **P15** | Reconexión y reconciliación | Todos | Al reconectar WSS se reconcilia el último estado con REST | **Correcto** |
| **P16** | Diseño responsivo Mobile First | Todos | Control, Editor de Demos y «Mis Vehículos» se adaptan a celulares, tabletas y computadoras | **Correcto** |
| **P17** | Registro en Auditoría | Administrador | Verificación de bitácora con actor, acción, recurso y fecha | **Correcto** |

---

## 6. Variables de Entorno del Backend (AWS EC2)

* `DB_HOST`: Endpoint de la instancia Amazon RDS MySQL.
* `DB_PORT`: Puerto de conexión a MySQL (3306).
* `DB_NAME`: Nombre de la base de datos (`vehiculo_iot`).
* `DB_USER`: Usuario con privilegios de ejecución y DDL en RDS.
* `DB_PASSWORD`: Contraseña de base de datos (secreta, no en repositorio).
* `JWT_SECRET_KEY`: Llave criptográfica para firma de tokens HMAC-SHA256.
* `API_KEY`: Clave fija para compatibilidad con endpoints heredados.
* `CORS_ORIGINS`: Lista separada por comas de orígenes permitidos (`https://ingriis.github.io,http://localhost:8081`).

---

## 7. Instrucciones de Ejecución Local

### Frontend:
```powershell
cd frontend
py server/serve.py
# Abrir en el navegador http://localhost:8081
```

### Backend:
```powershell
cd work/vehiculo-iot-api-cors/vehiculo-iot-api
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m app.main
# Swagger interactivo en http://127.0.0.1:8000/docs
```
