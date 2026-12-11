const motions = {
  AVANZAR: [1, 0, 0, 'Avanzando'],
  RETROCEDER: [-1, 0, 0, 'Retrocediendo'],
  GIRAR_IZQUIERDA: [0, 1, 0, 'Girando a la izquierda'],
  GIRAR_DERECHA: [0, -1, 0, 'Girando a la derecha'],
  AVANZAR_IZQUIERDA: [1, 1, 0, 'Avanzando a la izquierda'],
  AVANZAR_DERECHA: [1, -1, 0, 'Avanzando a la derecha'],
  RETROCEDER_IZQUIERDA: [-1, 1, 0, 'Retrocediendo a la izquierda'],
  RETROCEDER_DERECHA: [-1, -1, 0, 'Retrocediendo a la derecha'],
  SUBIR_HORQUILLAS: [0, 0, 1, 'Subiendo las horquillas'],
  BAJAR_HORQUILLAS: [0, 0, -1, 'Bajando las horquillas'],
};
const liftSpeed = 17; // Milímetros por segundo en la vista preliminar.
const manualPreviewMs = 600;

function soundIcon(THREE, root) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = '#0d182b';
  context.strokeStyle = '#55e7ff';
  context.lineWidth = 6;
  context.beginPath();
  context.arc(64, 64, 52, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.fillStyle = '#ffffff';
  context.font = 'bold 74px system-ui';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('♪', 64, 66);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: 0x55e7ff, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  sprite.position.set(0, 77, -12);
  sprite.scale.set(17, 17, 1);
  sprite.renderOrder = 2;
  root.add(sprite);
  return sprite;
}

export function bindPreviewControls({ THREE, model, travel, render, camera, orbit }) {
  const height = document.getElementById('height');
  const activity = document.getElementById('activity');
  const resetCar = document.getElementById('reset-car');
  const lightsButton = document.getElementById('twin-lights');
  const soundButton = document.getElementById('twin-sound');
  const beam = new THREE.SpotLight(0xffdf91, 0.42, 0.26, 0.35, 0.55, 1.5);
  beam.position.set(11, 53, 1.8);
  beam.target.position.set(11, 0, 135);
  model.root.add(beam, beam.target);
  model.setLights(true);
  const sound = soundIcon(THREE, model.root);
  const cameraDelta = new THREE.Vector3();
  let forkHeight = 0;
  let frame = 0;
  let activeName;

  function setHeight(value) {
    forkHeight = THREE.MathUtils.clamp(value, 0, travel);
    model.setForkHeight(forkHeight / 1000);
    height.value = `${Math.round(forkHeight)} mm`;
  }

  function stop(message = 'Animación detenida') {
    cancelAnimationFrame(frame);
    frame = 0;
    activeName = undefined;
    sound.scale.set(17, 17, 1);
    activity.textContent = message;
  }

  function move(name, duration, source) {
    if (activeName === name) return;
    const [drive, turn, lift, label] = motions[name];
    const target = lift > 0 ? travel : 0;
    const limitLabel = lift > 0 ? 'Altura máxima del modelo' : 'Altura mínima del modelo';
    if (lift && forkHeight === target) {
      stop(limitLabel);
      return;
    }
    stop(`${label} · estimado por ${source}`);
    activeName = name;
    const startedAt = performance.now();
    const initialHeight = forkHeight;
    const fullLift = lift && source === 'REST';
    const visualDuration = fullLift ? Math.min(duration, 420) : duration;
    let previous = startedAt;
    const deadline = startedAt + visualDuration;

    function step(now) {
      const elapsed = Math.min(now, deadline) - previous;
      const dt = Math.max(0, Math.min(elapsed, 40)) / 1000;
      previous = now;
      if (fullLift) setHeight(THREE.MathUtils.lerp(initialHeight, target, Math.min(1, Math.max(0, (now - startedAt) / visualDuration))));
      else if (lift) setHeight(forkHeight + lift * liftSpeed * dt);
      else {
        model.root.rotation.y += turn * 0.9 * dt;
        const distance = drive * 0.06 * dt;
        cameraDelta.set(Math.sin(model.root.rotation.y) * distance, 0, Math.cos(model.root.rotation.y) * distance);
        model.root.position.add(cameraDelta);
        cameraDelta.subVectors(model.root.position, orbit.target).setY(0);
        const followRadius = Math.min(0.065, camera.position.distanceTo(orbit.target) * 0.32);
        if (cameraDelta.lengthSq() > followRadius ** 2) {
          cameraDelta.setLength(cameraDelta.length() - followRadius);
          camera.position.add(cameraDelta);
          orbit.target.add(cameraDelta);
        }
        for (const [name, wheel] of Object.entries(model.wheels)) {
          const track = name.endsWith('_left') ? 1 : -1;
          wheel.rotation.x += (distance - turn * track * 0.018 * dt) / (wheel.position.y / 1000);
        }
      }
      const iconSize = soundButton.getAttribute('aria-pressed') === 'true'
        ? 17 + 3 * Math.sin(Math.PI * Math.min(1, Math.max(0, (now - startedAt) / visualDuration))) : 17;
      sound.scale.set(iconSize, iconSize, 1);
      render();
      if (now < deadline && (!lift || forkHeight !== target)) frame = requestAnimationFrame(step);
      else stop(lift && forkHeight === target ? limitLabel : undefined);
    }

    frame = requestAnimationFrame(step);
  }

  resetCar.disabled = false;
  resetCar.addEventListener('click', () => {
    stop('Posición del modelo restablecida');
    model.root.position.set(0, 0, 0);
    model.root.rotation.set(0, 0, 0);
    for (const wheel of Object.values(model.wheels)) wheel.rotation.x = 0;
    setHeight(0);
    orbit.reset();
    render();
  });

  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  function applyAccessory(name) {
    const isLight = name === 'LUCES';
    const button = isLight ? lightsButton : soundButton;
    const enabled = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(enabled));
    if (isLight) {
      model.setLights(enabled);
      beam.intensity = enabled ? 0.42 : 0;
    } else {
      sound.material.opacity = enabled ? 1 : 0.4;
      sound.material.color.setHex(enabled ? 0x55e7ff : 0xa1b1c7);
    }
    const label = isLight ? (enabled ? 'Luces encendidas' : 'Luces apagadas') : (enabled ? 'Sonido activo' : 'Sonido apagado');
    activity.textContent = `${label} en el modelo · estimado por WSS`;
    render();
  }

  return {
    applyAcceptedMotion(name, duration) {
      if (Object.hasOwn(motions, name)) move(name, duration, 'REST');
    },
    applyEvent(event, name) {
      if (name === 'DETENER') { stop(); render(); return true; }
      if (name === 'LUCES' || name === 'SONIDO') { applyAccessory(name); return true; }
      if (!Object.hasOwn(motions, name)) return false;
      const manualPreview = event.origin === 'MANUAL' && event.duracion_ms == null;
      const duration = manualPreview ? manualPreviewMs : event.duracion_ms;
      if (!Number.isInteger(duration) || duration <= 0 || duration > 10000) return false;
      const timestamp = Date.parse(event.timestamp);
      if (!Number.isFinite(timestamp)) return false;
      const remaining = manualPreview ? duration : duration - Math.max(0, Date.now() - timestamp);
      if (remaining <= 0) return false;
      move(name, remaining, manualPreview ? 'WSS (duración aproximada)' : 'WSS');
      return true;
    },
    stop,
  };
}
