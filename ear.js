// 전자레인지의 '삐' 소리를 듣는다. 소리는 폰 안에서만 살피고 녹음하거나 보내지 않는다.

// 1~5kHz에서 한 음만 주변보다 26dB 넘게 솟아 있으면 '삐'로 본다. 웅 하는 소리와 바람 소리는 솟지 않는다.
// 목소리는 여러 음이 나란히 솟으므로, 배음을 뺀 다른 음이 12dB 안쪽까지 올라오면 '삐'가 아니다.
export function toneOf(db, hz) {
  const band = Array.from(db.slice(Math.round(1000 / hz), Math.round(5000 / hz)));
  const top = Math.max(...band), usual = [...band].sort((a, b) => a - b)[band.length >> 1];
  const at = (Math.round(1000 / hz) + band.indexOf(top)) * hz;
  if (top < -75 || top - usual < 26) return 0;
  for (let i = Math.round(400 / hz); i * hz < 5000; i++) {
    const off = Math.abs(i * hz - Math.max(1, Math.round(i * hz / at)) * at);
    if (off > 130 && db[i] > top - 12) return 0;
  }
  return at;
}

// 같은 높이로 70ms 이상 이어져야 한 번으로 센다. 말소리는 높이가 계속 흔들려서 걸러진다.
export function beepCounter(onBeep) {
  let last = 0, held = 0, first = 0;
  return (tone) => {
    held = tone && (!held || Math.abs(tone - first) < 50) ? held + 1 : tone ? 1 : 0;
    if (held === 1) first = tone;
    if (held === 4) { onBeep(last = tone); }
    return last;
  };
}

// 듣기를 시작하고, 멈추는 함수를 돌려준다.
export async function listen(onBeep, onBars) {
  const audio = new AudioContext();
  let mic;
  try {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    await audio.resume();
  } catch (e) { audio.close(); throw e; }
  const ear = new AnalyserNode(audio, { fftSize: 2048, smoothingTimeConstant: 0 }), hz = audio.sampleRate / 2048;
  audio.createMediaStreamSource(mic).connect(ear);
  const db = new Float32Array(ear.frequencyBinCount), count = beepCounter(onBeep);
  const tick = setInterval(() => {
    ear.getFloatFrequencyData(db); count(toneOf(db, hz));
    onBars(Array.from({ length: 16 }, (_, i) => Math.min(1, Math.max(0, (Math.max(...db.slice(4 + i * 13, 17 + i * 13)) + 95) / 60))));
  }, 20);
  return () => { clearInterval(tick); mic.getTracks().forEach((t) => t.stop()); audio.close(); };
}
