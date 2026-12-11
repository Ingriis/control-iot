import { localMotions } from './twin-inputs.js';

const motions = {
  forward: [1, 0, 0, 'Avanzando'],
  reverse: [-1, 0, 0, 'Retrocediendo'],
  forwardLeft: [1, 1, 0, 'Avanzando a la izquierda'],
  forwardRight: [1, -1, 0, 'Avanzando a la derecha'],
  reverseLeft: [-1, 1, 0, 'Retrocediendo a la izquierda'],
  reverseRight: [-1, -1, 0, 'Retrocediendo a la derecha'],
  lift: [0, 0, 1, 'Subiendo las horquillas'],
  lower: [0, 0, -1, 'Bajando las horquillas'],
};
const liftSpeed = 17; // Milímetros por segundo en la vista preliminar.
const driveKeys = { arrowup: 'forward', w: 'forward', arrowdown: 'reverse', s: 'reverse', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };

export function bindPreviewControls({ THREE, model, travel, render, camera, orbit }) {
  const height = document.getElementById('height');
  const activity = document.getElementById('activity');
  const lights = document.getElementById('lights');
  const sound = document.getElementById('sound');
  const stopButton = document.getElementById('stop');
  const resetCar = document.getElementById('reset-car');
  const buttons = document.querySelectorAll('[data-motion]');
  const beam = new THREE.SpotLight(0xffdf91, 0.14, 0.26, 0.43, 0.65, 1.5);
  beam.position.set(11, 53, 3);
  beam.target.position.set(11, 0, 135);
  model.root.add(beam, beam.target);
  model.setLights(true);
  const cameraDelta = new THREE.Vector3();
  let forkHeight = 0;
  let frame = 0;
  let audio;
  let tone;
  let external = false;
  let keyboardMotion;
  const heldKeys = new Set();

  function setHeight(value) {
    forkHeight = THREE.MathUtils.clamp(value, 0, travel);
    model.setForkHeight(forkHeight / 1000);
    height.value = `${Math.round(forkHeight)} mm`;
  }

  function stop(message = 'Detenido') {
    cancelAnimationFrame(frame);
    frame = 0;
    tone?.stop();
    tone = undefined;
    activity.textContent = message;
  }

  function playTone(frequency, length, volume) {
    if (!audio || audio.state !== 'running') return;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + length);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.addEventListener('ended', () => {
      oscillator.disconnect();
      gain.disconnect();
      if (tone === oscillator) tone = undefined;
    }, { once: true });
    oscillator.start();
    oscillator.stop(audio.currentTime + length);
    tone = oscillator;
  }

  function move([drive, turn, lift, label], duration) {
    const target = lift > 0 ? travel : 0;
    const limitLabel = lift > 0 ? 'Altura máxima' : 'Altura mínima';
    if (lift && forkHeight === target) {
      stop(limitLabel);
      return;
    }
    stop(label);
    let previous = performance.now();
    const deadline = previous + (duration ?? (lift ? Infinity : 420));
    let played = false;

    function step(now) {
      const timeLeft = (deadline - now) / 1000;
      const durationLeft = lift ? Math.min(timeLeft, Math.abs(target - forkHeight) / liftSpeed) : timeLeft;
      const held = duration === Infinity;
      if ((!played || held) && !tone && sound.getAttribute('aria-pressed') === 'true' && audio?.state === 'running' && durationLeft > 0) {
        playTone(lift ? 125 : 80, held ? Math.min(0.4, durationLeft) : durationLeft, 0.065);
        played = true;
      }
      const elapsed = Math.min(now, deadline) - previous;
      const dt = Math.max(0, Math.min(elapsed, 40)) / 1000;
      previous = now;
      if (lift) setHeight(forkHeight + lift * liftSpeed * dt);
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
      render();
      if (now < deadline && (!lift || forkHeight !== target)) frame = requestAnimationFrame(step);
      else stop(lift && forkHeight === target ? limitLabel : undefined);
    }

    frame = requestAnimationFrame(step);
  }

  async function enableAudio() {
    if (sound.getAttribute('aria-pressed') !== 'true') return;
    try {
      audio ??= new AudioContext();
      if (audio.state !== 'running') await audio.resume();
    } catch {
      sound.setAttribute('aria-pressed', 'false');
      activity.textContent = 'Sonido no disponible';
    }
  }

  function clearKeyboard() {
    heldKeys.clear();
    keyboardMotion = undefined;
  }

  function updateKeyboard() {
    const directions = new Set([...heldKeys].map(key => driveKeys[key]));
    const traction = directions.has('forward') === directions.has('reverse') ? '' : directions.has('forward') ? 'forward' : 'reverse';
    const steer = directions.has('left') === directions.has('right') ? '' : directions.has('left') ? 'Left' : 'Right';
    const next = traction ? traction + steer : undefined;
    if (keyboardMotion === next) return;
    keyboardMotion = next;
    if (next) move(motions[next], Infinity);
    else stop();
  }

  function stopFromInput(message) {
    clearKeyboard();
    stop(message);
  }

  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (event.key === 'Escape') { stopFromInput(); return; }
    if (external) return;
    const key = event.key.toLowerCase();
    if (!Object.hasOwn(driveKeys, key) && key !== 'r' && key !== 'f') return;
    event.preventDefault();
    if (event.repeat) return;
    void enableAudio();
    if (key === 'r' || key === 'f') {
      clearKeyboard();
      move(motions[key === 'r' ? 'lift' : 'lower']);
    } else {
      heldKeys.add(key);
      updateKeyboard();
    }
  });
  window.addEventListener('keyup', event => {
    if (heldKeys.delete(event.key.toLowerCase())) updateKeyboard();
  });
  window.addEventListener('blur', () => { if (!external) stopFromInput(); });

  for (const button of buttons) button.addEventListener('click', () => {
    clearKeyboard();
    void enableAudio();
    move(motions[button.dataset.motion]);
  });
  lights.addEventListener('click', () => {
    const enabled = lights.getAttribute('aria-pressed') !== 'true';
    lights.setAttribute('aria-pressed', String(enabled));
    model.setLights(enabled);
    beam.intensity = enabled ? 0.14 : 0;
    render();
  });
  sound.addEventListener('click', () => {
    const enabled = sound.getAttribute('aria-pressed') !== 'true';
    sound.setAttribute('aria-pressed', String(enabled));
    if (enabled) void enableAudio();
    else { tone?.stop(); tone = undefined; }
  });
  stopButton.addEventListener('click', () => stopFromInput());
  resetCar.addEventListener('click', () => {
    stopFromInput('Carro en posición inicial');
    model.root.position.set(0, 0, 0);
    model.root.rotation.set(0, 0, 0);
    for (const wheel of Object.values(model.wheels)) wheel.rotation.x = 0;
    setHeight(0);
    orbit.reset();
    render();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopFromInput(); });
  for (const control of [stopButton, resetCar, lights, sound, ...buttons]) control.disabled = false;
  return {
    setExternal(active) {
      external = active;
      stopFromInput();
      for (const button of buttons) button.disabled = active;
    },
    applyEvent(event) {
      const name = localMotions[event.id_comando];
      if (name === 'stop') { stop(); return true; }
      if (!motions[name] || !Number.isInteger(event.duracion_ms) || event.duracion_ms <= 0 || event.duracion_ms > 10000) return false;
      const remaining = event.duracion_ms - Math.max(0, Date.now() - Date.parse(event.timestamp));
      if (remaining <= 0) return false;
      move(motions[name], remaining);
      return true;
    },
    stop,
  };
}
