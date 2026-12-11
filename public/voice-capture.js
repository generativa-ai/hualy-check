// Deliver short mono frames to the interview without playing the microphone back.
class HualyCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Float32Array(2048);
    this.used = 0;
  }
  process(inputs, outputs) {
    const channel = inputs[0]?.[0];
    const size = channel?.length ?? outputs[0][0].length;
    for (let i = 0; i < size; i++) {
      this.frame[this.used++] = channel?.[i] ?? 0;
      if (this.used === this.frame.length) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Float32Array(2048);
        this.used = 0;
      }
    }
    return true;
  }
}
registerProcessor("hualy-capture", HualyCapture);
