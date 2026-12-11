import { createApi } from './api.js';
import { loadConfig } from './config.js';
import { VehicleSocket } from './websocket.js';
import { bindTwinRestControl } from './twin-rest-control.js?v=manual-wss-2';

export function createTwinEventFilter(vehicle, commands, connectedAt = Date.now()) {
  const catalog = new Map(commands.filter(command => Number(command.activo) === 1)
    .map(command => [Number(command.id_comando), Number(command.codigo)]));
  let lastTimestamp = connectedAt;
  let lastSequence;
  const seen = new Set();
  return raw => {
    let event;
    try { event = JSON.parse(raw); } catch { return null; }
    if (event?.type !== 'movement' || !['MANUAL', 'DEMO'].includes(event.origin) || String(event.id_vehiculo) !== String(vehicle)) return null;
    if (catalog.get(Number(event.id_comando)) !== Number(event.codigo) || !Number.isInteger(Number(event.codigo))) return null;
    const timestamp = Date.parse(event.timestamp);
    if (!Number.isFinite(timestamp) || timestamp < lastTimestamp || Math.abs(Date.now() - timestamp) > 5000) return null;
    const sequence = event.sequence ?? event.seq;
    if (sequence != null && (!Number.isSafeInteger(sequence) || sequence < 0 || (lastSequence != null && sequence <= lastSequence))) return null;
    const key = event.event_id ?? `${event.origin}:${event.timestamp}:${event.id_comando}:${event.id_demo_movimiento ?? ''}`;
    if (seen.has(key)) return null;
    seen.add(key);
    if (seen.size > 128) seen.delete(seen.values().next().value);
    lastTimestamp = timestamp;
    if (sequence != null) lastSequence = sequence;
    return event;
  };
}

export function bindTwinDiagnostics(twin) {
  const connect = document.getElementById('twin-connect');
  const status = document.getElementById('twin-network');
  const eventLabel = document.getElementById('twin-event');
  const config = loadConfig();
  const api = createApi(config);
  const control = bindTwinRestControl(api, twin);
  let socket;
  let session = 0;

  function service(name, label, state) {
    const indicator = document.getElementById(`twin-${name}`);
    indicator.textContent = label;
    indicator.dataset.state = state;
  }

  function close(message) {
    session += 1;
    socket?.stop();
    socket = undefined;
    control.setReady(false);
    twin.stop();
    connect.hidden = false;
    service('wss', 'Desconectado', 'error');
    status.textContent = message;
    eventLabel.textContent = 'Pose física sin verificar.';
  }

  async function open() {
    const current = ++session;
    socket?.stop();
    control.setReady(false);
    connect.hidden = true;
    service('api', 'Conectando…', 'pending');
    service('wss', 'Conectando…', 'pending');
    service('rds', 'Verificando…', 'pending');
    status.textContent = 'Consultando API y RDS…';
    eventLabel.textContent = '';
    async function canOperate() {
      const profile = await api.getMe();
      const role = (profile.user ?? profile).rol?.toUpperCase();
      if (role === 'ADMINISTRADOR') return true;
      if (role !== 'USUARIO') return false;
      const vehicles = await api.getMyVehicles();
      return vehicles.some(vehicle => String(vehicle.id_vehiculo) === config.vehicleId);
    }
    const [health, database, commands, state, permission] = await Promise.allSettled([
      api.getApiHealth(), api.getDatabaseHealth(), api.getCommands(), api.getVehicleState(),
      canOperate(),
    ]);
    if (current !== session) return;
    const apiStatus = health.value?.status === 'available' ? 'disponible' : 'sin verificar';
    const dbStatus = database.value?.status === 'available' ? 'disponible' : 'sin verificar';
    service('api', apiStatus === 'disponible' ? 'Conectada' : 'Sin verificar', apiStatus === 'disponible' ? 'online' : 'error');
    service('rds', dbStatus === 'disponible' ? 'Activo · conectado' : 'Sin verificar', dbStatus === 'disponible' ? 'online' : 'error');
    if (apiStatus !== 'disponible' || !Array.isArray(commands.value) || state.status !== 'fulfilled') {
      close('No se pudo consultar el catálogo o el estado de la unidad.');
      return;
    }
    const stop = commands.value.find(command => command.nombre === 'DETENER' && Number(command.activo) === 1);
    const names = new Map(commands.value.map(command => [Number(command.id_comando), command.nombre]));
    control.configure(commands.value, permission.value === true);
    eventLabel.textContent = `Catálogo: ${commands.value.length} · DETENER: ${stop?.codigo ?? 'sin verificar'} · Pose física sin verificar.`;
    let validate;
    socket = new VehicleSocket(config.websocketUrl, connection => {
      if (current !== session) return;
      if (connection === 'reconnecting') {
        close('Se perdió la conexión WSS.');
      } else if (connection === 'online') {
        validate = createTwinEventFilter(config.vehicleId, commands.value);
        control.setReady(true);
        service('wss', 'online', 'online');
        status.textContent = permission.value !== true ? 'Inicia sesión en CONTROL con acceso a la unidad 1.'
          : !stop ? 'DETENER no está disponible en el catálogo.' : 'Unidad 1 conectada por REST y WSS.';
      }
    }, raw => {
      const received = performance.now();
      const event = validate?.(raw);
      if (!event) return;
      requestAnimationFrame(() => {
        if (current !== session) return;
        const name = names.get(Number(event.id_comando));
        const manualPreview = event.origin === 'MANUAL' && event.duracion_ms == null
          && !['DETENER', 'LUCES', 'SONIDO'].includes(name);
        let result = 'Registro sin animación';
        if (manualPreview && control.isLocalMovement(name)) result = 'Orden del visor registrada';
        else if (twin.applyEvent(event, name)) result = manualPreview ? 'Animación con duración estimada' : 'Evento visualizado';
        eventLabel.textContent = `Registro WSS: ${event.comando || event.codigo} · ${Math.round(performance.now() - received)} ms hasta procesar · ${result} · Pose física sin verificar.`;
      });
    });
    socket.start();
  }
  connect.addEventListener('click', () => void open());
  void open();
  window.addEventListener('pagehide', () => close('Diagnóstico desconectado.'));
}
