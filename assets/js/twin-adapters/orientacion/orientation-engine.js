export const wrapDegrees = (value) => ((value + 180) % 360 + 360) % 360 - 180;
export const relativeOrientation = (sample, neutral) => ({ beta:wrapDegrees(sample.beta-neutral.beta), gamma:wrapDegrees(sample.gamma-neutral.gamma), alpha:wrapDegrees(sample.alpha-neutral.alpha) });
export function orientationCandidate(relative, config) {
  if (!relative || Object.values(relative).some((v)=>!Number.isFinite(v))) return null;
  const pitch=relative.beta*(config.invertPitch===false?1:-1);
  const tracks=relative.gamma*(config.invertTracks===false?1:-1);
  const cabin=relative.alpha*(config.invertCabin===false?1:-1);
  const axes=[];
  if (Math.abs(pitch)>=config.deadZoneTracksDeg) axes.push({ axis:'pitch', direction:pitch>0?'AVANZAR':'RETROCEDER', score:Math.abs(pitch)/config.deadZoneTracksDeg });
  if (Math.abs(tracks)>=config.deadZoneTracksDeg) axes.push({ axis:'tracks', direction:tracks>0?'GIRAR_DERECHA':'GIRAR_IZQUIERDA', score:Math.abs(tracks)/config.deadZoneTracksDeg });
  if (Math.abs(cabin)>=config.deadZoneCabDeg) axes.push({ axis:'cab', direction:cabin>0?'GIRAR_DERECHA_CABINA':'GIRAR_IZQUIERDA_CABINA', score:Math.abs(cabin)/config.deadZoneCabDeg });
  axes.sort((a,b)=>b.score-a.score);
  if (axes.length>1&&axes[0].score<axes[1].score*(config.axisDominanceRatio??1.2)) return { conflict:true, candidate:null };
  return { conflict:false, candidate:axes[0]?.direction ?? 'DETENER', axis:axes[0]?.axis ?? 'neutral' };
}
