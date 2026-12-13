// Short original one-shots. Render once into the normal voice pool so distance,
// muting, ducking and co-op event playback match the rest of the soundscape.
// Each partial has onset, length, start/end pitch, gain, attack and optional breath.
type Partial = [number, number, number, number, number, number, number?];
export const tones: Record<string, Partial[]> = {
  tide_cut: [
    [0,.21,360,68,.54,.037,.95], [.023,.16,1560,365,.2,.028,.7],
    [.042,.2,142,51,.45,.016], [.042,.245,1060,972,.12,.006],
  ],
  tide_spin: [
    [0,.41,225,63,.66,.06,.83], [.081,.36,88,43,.47,.017],
    [.124,.355,799,661,.23,.026,.12], [.155,.365,1301,1067,.18,.03],
  ],
  sun_cast: [
    [0,.34,64,228,.57,.012], [.013,.26,135,959,.29,.048,.72],
    [.04,.34,296,493,.23,.064], [.065,.32,441,742,.16,.061], [.12,.28,883,989,.1,.021],
  ],
  moon_cast: [
    [0,.205,352,150,.52,.023,.66], [.024,.43,983,743,.22,.007],
    [.025,.255,149,95,.49,.016], [.084,.32,1479,1113,.15,.005],
    [.291,.42,326,661,.21,.107,.3], [.395,.34,451,990,.14,.13],
  ],
  pact_aegis: [
    [0,.39,128,48,.57,.014], [0,.31,260,719,.42,.055,.95],
    [.045,.9,294,294,.36,.031], [.091,.85,441,440,.27,.034], [.16,.86,883,880,.15,.02],
  ],
  pact_vortex: [
    [0,.76,260,57,.65,.053,.79], [.023,.74,112,48,.5,.071],
    [.06,.82,770,195,.19,.119,.35], [.174,.79,995,294,.12,.12],
    [.38,.78,594,148,.18,.11,.75],
  ],
  pact_bird: [
    [0,.39,136,74,.5,.033,.42], [.021,.52,328,498,.37,.1], [.076,.6,496,745,.26,.087],
    [.23,.32,729,1403,.19,.077], [.354,.48,1403,891,.13,.05,.16],
  ],
  sun_chirp: [[0,.15,182,83,.43,.016,.3], [.01,.19,1345,732,.14,.025], [.016,.16,753,452,.22,.027,.42]],
};

export function synth(parts: Partial[], rate: number) {
  const samples = new Float32Array(Math.ceil(Math.max(...parts.map(([start,len])=>start+len))*rate));
  let seed = 73;
  for (const [start,len,hz,end,gain,attack,breath=0] of parts) {
    const at = Math.floor(start*rate);
    let phase = 0, smooth = 0;
    for (let i=0; i<Math.floor(len*rate); i++) {
      const t=i/rate, u=t/len;
      const f=hz+(end-hz)*u*(2-u);
      phase+=f*2*Math.PI/rate;
      const rise=Math.min(1,t/attack);
      const env=gain*rise*(2-rise)*(1-u)**2;
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      // Sweep the bandwidth of a seeded noise layer with the pitch.
      smooth+=(seed/2147483648-1-smooth)*Math.min(.92,17*f/rate);
      samples[at+i]+=env*(Math.sin(phase)*(1-breath)+smooth*breath*1.94);
    }
  }
  for (let i=0;i<samples.length;i++) samples[i]=Math.tanh(samples[i]*1.57)*.88;
  return samples;
}

export function fillTones(ctx: BaseAudioContext, bank: Map<string, AudioBuffer[]>) {
  const rate=24000;
  for (const [name,parts] of Object.entries(tones)) {
    const samples=synth(parts,rate);
    const buffer=ctx.createBuffer(1,samples.length,rate);
    buffer.getChannelData(0).set(samples);
    bank.set(name,[buffer]);
  }
}
