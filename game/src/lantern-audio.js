// Synthesised sound only: no audio files, no network. A low atlas-drone under small honest noises —
// chalk scratch, shard chime, portal wash, warden sting, gate sigh. M mutes everything.

export function makeLanternAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let droneNodes = null;

  function ensureContext() {
    if (context) { if (context.state === "suspended") context.resume(); return true; }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(context.destination);
    return true;
  }

  function tone(frequency, seconds, type, gainValue, slideTo) {
    if (!ensureContext() || muted) return;
    const start = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain); gain.connect(master);
    oscillator.start(start); oscillator.stop(start + seconds + 0.02);
  }

  function noiseBurst(seconds, gainValue, filterFrequency) {
    if (!ensureContext() || muted) return;
    const start = context.currentTime;
    const buffer = context.createBuffer(1, Math.max(1, context.sampleRate * seconds), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass"; filter.frequency.value = filterFrequency;
    const gain = context.createGain(); gain.gain.value = gainValue;
    source.connect(filter); filter.connect(gain); gain.connect(master);
    source.start(start);
  }

  return {
    unlock() { ensureContext(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() { return muted; },
    startDrone() {
      if (!ensureContext() || droneNodes) return;
      const gain = context.createGain(); gain.gain.value = 0.035; gain.connect(master);
      const low = context.createOscillator(); low.type = "sine"; low.frequency.value = 55;
      const fifth = context.createOscillator(); fifth.type = "sine"; fifth.frequency.value = 82.4;
      const slowSwell = context.createOscillator(); slowSwell.frequency.value = 0.07;
      const swellGain = context.createGain(); swellGain.gain.value = 0.018;
      slowSwell.connect(swellGain); swellGain.connect(gain.gain);
      low.connect(gain); fifth.connect(gain);
      low.start(); fifth.start(); slowSwell.start();
      droneNodes = { low, fifth, slowSwell, gain };
    },
    footstep(inWater) { noiseBurst(0.07, inWater ? 0.16 : 0.07, inWater ? 700 : 1500); },
    chalkScratch() { noiseBurst(0.16, 0.2, 2600); },
    shardChime(count) { tone(740 + count * 90, 0.5, "sine", 0.22); tone(1480 + count * 120, 0.35, "triangle", 0.1); },
    brazierFlare() { noiseBurst(0.4, 0.18, 500); tone(196, 0.4, "triangle", 0.12, 294); },
    portalWash() { tone(320, 0.55, "sine", 0.2, 980); noiseBurst(0.5, 0.12, 1100); },
    floodWarning() { tone(174, 0.6, "triangle", 0.16, 130); },
    wardenSting() { tone(880, 0.35, "sawtooth", 0.14, 440); tone(466, 0.5, "square", 0.07, 233); },
    caughtThud() { tone(110, 0.45, "sine", 0.3, 55); noiseBurst(0.25, 0.2, 300); },
    coldDraft() { noiseBurst(0.7, 0.1, 900); },
    gateUnlock() { tone(392, 0.7, "triangle", 0.2); tone(587, 0.9, "sine", 0.18); tone(784, 1.1, "sine", 0.14); },
    depthCharted() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.6, "triangle", 0.16), i * 130)); },
    oilDied() { tone(330, 1.4, "sine", 0.2, 82); },
  };
}
