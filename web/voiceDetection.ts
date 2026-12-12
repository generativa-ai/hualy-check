// Accumulate energy over a short window so gaps between syllables do not
// reset detection. The playback floor is higher to tolerate speaker leakage.
export class VoiceDetection {
  private floor = 0.00015;
  private voicedSeconds = 0;
  private silenceSeconds = 0;
  private onsetSeconds = 0.075;
  private onsetMin = Infinity;
  private onsetMax = 0;
  private ambientTime = 0;
  private ambientMin = Infinity;
  private ambientMax = 0;

  private speakerTail = 0;
  private previousFramePlayed = false;

  resetOnset() {
    // A short click can straddle two microphone frames (~93 ms at 44.1 kHz).
    this.onsetSeconds = 0.115;
    this.voicedSeconds = 0;
    this.onsetMin = Infinity;
    this.onsetMax = 0;
  }

  sample(
    rms: number,
    seconds: number,
    playbackLevel: number,
    playing = playbackLevel > 0,
  ) {
    // Echo can arrive after the output analyser has reached a gap in the question.
    if (this.previousFramePlayed && !playing) this.voicedSeconds = 0;
    this.previousFramePlayed = playing;
    this.speakerTail = Math.max(
      playbackLevel,
      this.speakerTail * Math.exp(-seconds / 0.18),
    );
    const overlapping = playing || this.speakerTail > 0.02;
    // A steady fan above the initial floor used to look like an endless vowel.
    // Estimate it from stable windows, even when it exceeds the old threshold.
    if (!overlapping) {
      this.ambientTime += seconds;
      this.ambientMin = Math.min(this.ambientMin, rms);
      this.ambientMax = Math.max(this.ambientMax, rms);
      if (this.ambientTime >= 0.4) {
        if (this.ambientMax < this.ambientMin * 1.55)
          this.floor = this.ambientMin;
        this.ambientTime = 0;
        this.ambientMin = Infinity;
        this.ambientMax = 0;
      }
    }
    const threshold = Math.max(
      0.00045,
      this.floor * 2.4,
      overlapping ? Math.max(0.004, this.speakerTail * 0.34) : 0,
    );
    const active = rms > threshold;
    if (!active && !overlapping) this.floor += (rms - this.floor) * 0.045;
    this.voicedSeconds = active
      ? Math.min(0.3, this.voicedSeconds + seconds)
      : Math.max(0, this.voicedSeconds - seconds * 0.6);
    if (this.voicedSeconds === 0) {
      this.onsetMin = Infinity;
      this.onsetMax = 0;
    } else {
      this.onsetMin = Math.min(this.onsetMin, rms);
      this.onsetMax = Math.max(this.onsetMax, rms);
    }
    this.silenceSeconds = rms > 0.00003 ? 0 : this.silenceSeconds + seconds;
    return {
      active,
      started: this.voicedSeconds >= (overlapping ? 0.18 : this.onsetSeconds) &&
        (overlapping || this.onsetMax > this.onsetMin * 1.3),
      silentInput: this.silenceSeconds >= 5,
      meter: Math.min(1, Math.sqrt(rms * 30)),
    };
  }
}
