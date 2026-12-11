// Altered auditory feedback: delay (DAF) and pitch shift (FAF) of the user's own voice.
class AAFProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'delay', defaultValue: 0.075, minValue: 0, maxValue: 0.5 },
      { name: 'ratio', defaultValue: 1, minValue: 0.5, maxValue: 2 },
      { name: 'gain', defaultValue: 1, minValue: 0, maxValue: 2 },
    ];
  }
  constructor() {
    super();
    this.size = sampleRate * 2;
    this.buf = new Float32Array(this.size);
    this.w = 0;
    this.phase = 0;
    this.win = Math.round(sampleRate * 0.04);
  }
  read(d) {
    let pos = this.w - d;
    while (pos < 0) pos += this.size;
    const i = Math.floor(pos), f = pos - i;
    const a = this.buf[i % this.size], b = this.buf[(i + 1) % this.size];
    return a + (b - a) * f;
  }
  process(inputs, outputs, params) {
    const inp = inputs[0][0], out = outputs[0];
    if (!inp) return true;
    const delay = params.delay[0] * sampleRate, ratio = params.ratio[0], gain = params.gain[0];
    for (let n = 0; n < inp.length; n++) {
      this.buf[this.w] = inp[n];
      let y;
      if (Math.abs(ratio - 1) < 0.005) y = this.read(Math.max(1, delay));
      else {
        this.phase += (1 - ratio) / this.win;
        this.phase -= Math.floor(this.phase);
        const p2 = (this.phase + 0.5) % 1;
        const g1 = 0.5 - 0.5 * Math.cos(2 * Math.PI * this.phase), g2 = 0.5 - 0.5 * Math.cos(2 * Math.PI * p2);
        y = g1 * this.read(delay + 2 + this.phase * this.win) + g2 * this.read(delay + 2 + p2 * this.win);
      }
      y *= gain;
      for (let c = 0; c < out.length; c++) out[c][n] = y;
      this.w = (this.w + 1) % this.size;
    }
    return true;
  }
}
registerProcessor('aaf', AAFProcessor);
