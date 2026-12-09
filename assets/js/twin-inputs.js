import { initJoystick } from './joystick.js';
import { HandTracker } from '../../practica-5-1-cv-iot/js/hand-tracker.js';
import { getGestureCandidate, getHandSide } from '../../practica-5-1-cv-iot/js/gesture-engine.js';
import { orientationCandidate, relativeOrientation } from '../../practica-5-2-sensores-iot/js/orientation-engine.js';
import { createAudioManager } from '../../voz-iot/frontend/js/audio-manager.js';
import { interpretClip } from '../../voz-iot/frontend/js/ai-client.js';
import { isProposal } from '../../voz-iot/frontend/js/command-controller.js';
import { CONFIG as voiceConfig } from '../../voz-iot/frontend/js/config.js';

export const localMotions = Object.freeze({
  1: 'forward', 2: 'reverse', 5: 'lift', 6: 'lower', 9: 'stop',
  13: 'forwardLeft', 14: 'forwardRight', 15: 'reverseLeft', 16: 'reverseRight',
});

export function bindTwinInputs({ move, stop, status }) {
  const source = document.getElementById('twin-source');
  const activate = document.getElementById('twin-enable');
  const confirm = document.getElementById('twin-confirm');
  const joystick = document.getElementById('twin-stick');
  const video = document.getElementById('twin-video');
  let cleanup;
  let generation = 0;
  let proposal;
  let proposalTimer;

  function clearProposal() {
    clearTimeout(proposalTimer);
    proposal = undefined;
    confirm.hidden = true;
  }

  function dispatch(command, duration) {
    const motion = localMotions[command];
    if (motion === 'stop') stop();
    else if (motion) move(motion, duration);
  }

  function stableInput(delay) {
    let current;
    let since;
    let sent;
    return command => {
      const now = performance.now();
      if (command !== current) {
        if (sent) stop();
        current = command;
        since = now;
        sent = false;
      }
      if (command && !sent && now - since >= delay) {
        dispatch(command);
        sent = true;
      }
    };
  }

  const stick = initJoystick(joystick, document.getElementById('twin-knob'), {
    canMove: direction => !source.disabled && source.value === 'joystick' && ['forward', 'backward'].includes(direction),
    onDirection: direction => move(direction === 'forward' ? 'forward' : 'reverse'),
    onRelease: () => stop(),
  });

  function deactivate() {
    generation += 1;
    cleanup?.();
    cleanup = undefined;
    clearProposal();
    stick.reset();
    stop('Entrada lista');
    activate.disabled = false;
  }

  async function openCamera(current) {
    const tracker = new HandTracker();
    let stream;
    let frame;
    cleanup = () => {
      cancelAnimationFrame(frame);
      tracker.close();
      stream?.getTracks().forEach(track => track.stop());
      video.srcObject = null;
      video.hidden = true;
    };
    await tracker.initialize(status);
    if (current !== generation) { tracker.close(); return; }
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    if (current !== generation) { stream.getTracks().forEach(track => track.stop()); return; }
    video.srcObject = stream;
    await video.play();
    if (current !== generation) return;
    video.hidden = false;
    const stable = stableInput(500);
    let lastVideoTime;
    function scan(now) {
      if (video.currentTime !== lastVideoTime && video.readyState >= 2) {
        lastVideoTime = video.currentTime;
        const result = tracker.detect(video, now);
        const hands = result.landmarks.map((landmarks, index) => ({ landmarks, side: getHandSide(result, index, false) }));
        const candidate = getGestureCandidate(hands);
        if (candidate.kind === 'stop') { stable(null); stop(); }
        else stable(candidate.kind === 'command' && localMotions[candidate.commandId] ? candidate.commandId : null);
      }
      frame = requestAnimationFrame(scan);
    }
    status('Gestos activos');
    frame = requestAnimationFrame(scan);
  }

  async function openGyro(current) {
    const orientation = globalThis.DeviceOrientationEvent;
    if (!orientation) throw new Error('Giroscopio no disponible.');
    if (orientation.requestPermission && await orientation.requestPermission() !== 'granted') throw new Error('Permiso de orientación denegado.');
    if (current !== generation) return;
    let neutral;
    const stable = stableInput(350);
    function onOrientation({ alpha, beta, gamma }) {
      if (![alpha, beta, gamma].every(Number.isFinite)) { stable(null); return; }
      const sample = { alpha, beta, gamma };
      neutral ??= sample;
      const candidate = orientationCandidate(relativeOrientation(sample, neutral), { deadZoneTracksDeg: 14, deadZoneCabDeg: 35 });
      stable({ AVANZAR: 1, RETROCEDER: 2 }[candidate?.candidate] ?? null);
    }
    window.addEventListener('deviceorientation', onOrientation);
    cleanup = () => window.removeEventListener('deviceorientation', onOrientation);
    status('Inclina el dispositivo hacia delante o atrás');
  }

  function openVoice(current) {
    if (!voiceConfig.voiceEndpoint) throw new Error('Falta configurar el servicio de IA por voz.');
    const request = new AbortController();
    let attempt = 0;
    async function interpret(input) {
      const latest = ++attempt;
      clearProposal();
      try {
        const result = await interpretClip({ url: voiceConfig.voiceEndpoint, provider: 'groq', signal: request.signal, ...input });
        if (current !== generation || latest !== attempt) return;
        if (!isProposal(result) || !localMotions[result.codigo]) { status('Orden de voz no disponible'); return; }
        proposal = result;
        confirm.hidden = false;
        proposalTimer = setTimeout(clearProposal, voiceConfig.proposalTtlMs);
        status(`Confirma: ${localMotions[result.codigo]} · «${result.transcripcion}»`);
      } catch (error) {
        if (current === generation && latest === attempt) status(error.message);
      }
    }
    const audio = createAudioManager({ ...voiceConfig,
      onState: (_state, message) => { if (current === generation && !proposal) status(message); },
      onClip: blob => void interpret({ blob }), onText: transcript => void interpret({ transcript }),
    });
    if (!audio.supported) throw new Error('Este navegador no admite la entrada por voz.');
    cleanup = () => { request.abort(); audio.stop(); };
    audio.start();
  }

  source.addEventListener('change', () => {
    deactivate();
    const manual = source.value === 'joystick';
    joystick.hidden = manual === false;
    activate.hidden = manual;
    document.querySelectorAll('[data-motion]').forEach(button => { button.disabled = !manual; });
  });
  activate.addEventListener('click', async () => {
    deactivate();
    const current = generation;
    activate.disabled = true;
    try {
      if (source.value === 'gesture') await openCamera(current);
      if (source.value === 'gyro') await openGyro(current);
      if (source.value === 'voice') openVoice(current);
    } catch (error) {
      if (current === generation) { deactivate(); status(error.message); }
    }
  });
  confirm.addEventListener('click', () => {
    if (source.value !== 'voice' || !proposal) return;
    const { codigo, duracion_ms } = proposal;
    clearProposal();
    dispatch(codigo, duracion_ms);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) deactivate(); });
  source.disabled = false;
  return { deactivate };
}
