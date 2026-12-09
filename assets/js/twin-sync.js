import { createApi } from './api.js';
import { loadConfig } from './config.js';
import { VehicleSocket } from './websocket.js';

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
  const disconnect = document.getElementById('twin-disconnect');
  const status = document.getElementById('twin-network');
  const eventLabel = document.getElementById('twin-event');
  const config = loadConfig();
  const api = createApi(config);
  let socket;
  let session = 0;
  const badge = document.querySelector('.mode');

  function close(message) {
    session += 1;
    socket?.stop();
    socket = undefined;
    twin.setExternal(false);
    badge.textContent = 'DEMO local';
    connect.disabled = false;
    disconnect.disabled = true;
    status.textContent = message;
    eventLabel.textContent = 'Pose física sin verificar.';
  }

  connect.addEventListener('click', async () => {
    const current = ++session;
    twin.setExternal(true);
    badge.textContent = 'WSS · Solo lectura';
    connect.disabled = true;
    disconnect.disabled = false;
    status.textContent = 'Consultando API y RDS…';
    eventLabel.textContent = '';
    const [health, database, commands, state] = await Promise.allSettled([
      api.getApiHealth(), api.getDatabaseHealth(), api.getCommands(), api.getVehicleState(),
    ]);
    if (current !== session) return;
    const apiStatus = health.value?.status === 'available' ? 'disponible' : 'sin verificar';
    const dbStatus = database.value?.status === 'available' ? 'disponible' : 'sin verificar';
    const summary = `API ${apiStatus} · RDS ${dbStatus}`;
    if (apiStatus !== 'disponible' || !Array.isArray(commands.value) || state.status !== 'fulfilled') {
      close(`${summary} · Error al verificar el contrato. Vuelve a conectar manualmente.`);
      return;
    }
    const stop = commands.value.find(command => command.nombre === 'DETENER' && Number(command.activo) === 1);
    eventLabel.textContent = `Catálogo: ${commands.value.length} · DETENER: ${stop?.codigo ?? 'sin verificar'} · Pose física sin verificar.`;
    let validate;
    socket = new VehicleSocket(config.websocketUrl, connection => {
      if (current !== session) return;
      if (connection === 'reconnecting') {
        close(`${summary} · WSS desconectado. Conecta manualmente.`);
      } else if (connection === 'online') {
        validate = createTwinEventFilter(config.vehicleId, commands.value);
        status.textContent = `${summary} · WSS abierto, solo lectura`;
      } else status.textContent = `${summary} · Conectando WSS…`;
    }, raw => {
      const received = performance.now();
      const event = validate?.(raw);
      if (!event) return;
      requestAnimationFrame(() => {
        if (current !== session) return;
        const applied = twin.applyEvent(event);
        eventLabel.textContent = `Registro WSS: ${event.comando || event.codigo} · ${Math.round(performance.now() - received)} ms hasta procesar · ${applied ? 'Animación estimada' : 'Sin animación válida'} · Pose física sin verificar.`;
      });
    });
    socket.start();
  });
  disconnect.addEventListener('click', () => close('WSS desconectado · API y RDS sin verificar.'));
  window.addEventListener('pagehide', () => close('Diagnóstico desconectado.'));
}
