const neutral = { forward: false, backward: false, left: false, right: false };
const directions = {
  AVANZAR: { forward: true },
  RETROCEDER: { backward: true },
  AVANZAR_IZQUIERDA: { forward: true, left: true },
  AVANZAR_DERECHA: { forward: true, right: true },
  RETROCEDER_IZQUIERDA: { backward: true, left: true },
  RETROCEDER_DERECHA: { backward: true, right: true },
};
const forks = new Set(['SUBIR_HORQUILLAS', 'BAJAR_HORQUILLAS']);
const lease = 650;

export function createTwinRestControl(api, onChange, preview = {}) {
  let catalog = new Map();
  let authorized = false;
  let ready = false;
  let fault = false;
  let movement;
  let pending;
  let stopping;
  let timer;

  function canSend(name) {
    if (!catalog.has(name)) return false;
    return Object.keys(directions[name] ?? {}).every(signal => catalog.has({
      forward: 'AVANZAR', backward: 'RETROCEDER', left: 'GIRAR_IZQUIERDA', right: 'GIRAR_DERECHA',
    }[signal]));
  }

  function update(message) {
    onChange({ authorized, ready, fault, busy: Boolean(pending || movement || stopping), canSend }, message);
  }

  function stop({ emergency = false } = {}) {
    clearTimeout(timer);
    if (stopping) { update(); return stopping; }
    const active = movement;
    movement = undefined;
    if (!active && !emergency) { update(); return; }
    preview.stop?.();
    const stopId = catalog.get('DETENER');
    if (!authorized || !stopId) { update('Parada sin confirmar. Usa la parada física.'); return; }

    stopping = Promise.resolve(pending).catch(() => {}).then(async () => {
      const clearDrive = emergency || directions[active];
      const sendStop = emergency || forks.has(active);
      const results = await Promise.allSettled([
        ...(clearDrive ? [api.setControlState({ ...neutral, lease_ms: lease })] : []),
        ...(sendStop ? [api.registerMovement(stopId)] : []),
      ]);
      if (results.some(result => result.status === 'rejected')) {
        fault = true;
        ready = false;
        update('Parada sin confirmar. Usa la parada física.');
      } else update('Parada aceptada por REST.');
    }).finally(() => { stopping = undefined; update(); });
    update('Solicitando parada…');
    return stopping;
  }

  async function send(name) {
    if (!ready || pending || movement || stopping || !canSend(name)) return false;
    const signals = directions[name];
    if (signals || forks.has(name)) movement = name;
    pending = signals
      ? api.setControlState({ ...neutral, ...signals, lease_ms: lease })
      : api.registerMovement(catalog.get(name));
    update(`Enviando ${name.replaceAll('_', ' ')}…`);
    try {
      await pending;
      if (!stopping) {
        update(`${name.replaceAll('_', ' ')} aceptado por REST.`);
        if (movement) {
          timer = setTimeout(() => stop(), lease);
          preview.applyAcceptedMotion?.(movement, lease);
        } else if (name === 'LUCES' || name === 'SONIDO') preview.applyAcceptedAccessory?.(name);
      }
      return true;
    } catch {
      fault = true;
      ready = false;
      if (movement) void stop({ emergency: true });
      else if (!stopping) update('La orden REST no se confirmó. Vuelve a conectar.');
      return false;
    } finally {
      pending = undefined;
      update();
    }
  }

  return {
    configure(commands, allowed) {
      catalog = new Map(commands.filter(command => Number(command.activo) === 1 && Number(command.id_comando) > 0)
        .map(command => [command.nombre, Number(command.id_comando)]));
      authorized = allowed;
      update();
    },
    setReady(online) {
      ready = online && authorized && catalog.has('DETENER');
      if (online) fault = false;
      if (!ready) void stop();
      else update('Control REST disponible.');
    },
    send,
    stop,
  };
}

export function bindTwinRestControl(api, preview) {
  const emergency = document.getElementById('twin-stop');
  const feedback = document.getElementById('twin-command');
  const buttons = [...document.querySelectorAll('[data-command]')];
  const keys = new Set();
  const aliases = new Map([
    ['w', 'up'], ['arrowup', 'up'], ['s', 'down'], ['arrowdown', 'down'],
    ['a', 'left'], ['arrowleft', 'left'], ['d', 'right'], ['arrowright', 'right'],
    ['r', 'SUBIR_HORQUILLAS'], ['f', 'BAJAR_HORQUILLAS'], ['escape', 'stop'],
  ]);
  let keyboardEnabled = false;
  const control = createTwinRestControl(api, ({ authorized, ready, fault, busy, canSend }, message) => {
    keyboardEnabled = ready;
    if (!ready) keys.clear();
    if (fault) document.getElementById('twin-connect').hidden = false;
    emergency.disabled = !authorized || !canSend('DETENER');
    for (const button of buttons) button.disabled = !ready || busy || !canSend(button.dataset.command);
    if (message) feedback.textContent = message;
  }, preview);

  function keyboardDirection() {
    if (keys.has('up') === keys.has('down')) return null;
    const turn = keys.has('left') === keys.has('right') ? '' : keys.has('left') ? '_IZQUIERDA' : '_DERECHA';
    return (keys.has('up') ? 'AVANZAR' : 'RETROCEDER') + turn;
  }

  emergency.addEventListener('click', () => { keys.clear(); void control.stop({ emergency: true }); });
  for (const button of buttons) button.addEventListener('click', () => void control.send(button.dataset.command));
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input, select, textarea, [contenteditable]')) return;
    const key = aliases.get(event.key.toLowerCase());
    if (!key) return;
    if (key === 'stop') { if (!event.repeat) emergency.click(); return; }
    if (!keyboardEnabled) return;
    event.preventDefault();
    if (event.repeat) return;
    if (forks.has(key)) { void control.send(key); return; }
    keys.add(key);
    const direction = keyboardDirection();
    if (!direction) { if (keys.has('up') && keys.has('down')) void control.stop(); return; }
    if (key === 'up' || key === 'down') void control.send(direction);
    else void Promise.resolve(control.stop()).then(() => {
      if (keyboardDirection() === direction) void control.send(direction);
    });
  });
  window.addEventListener('keyup', event => {
    const key = aliases.get(event.key.toLowerCase());
    if (keys.delete(key) && (key === 'up' || key === 'down' || key === 'left' || key === 'right')) void control.stop();
  });
  function leave() { keys.clear(); void control.stop(); }
  window.addEventListener('blur', leave);
  window.addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
  return control;
}
