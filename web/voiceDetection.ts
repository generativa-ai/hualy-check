// Accumulate energy over a short window so gaps between syllables do not
// reset detection. The playback floor is higher to tolerate speaker leakage.
export class VoiceDetection {
  private floor = 0.00015;
  private voicedSeconds = 0;
  private silenceSeconds = 0;

  private speakerTail = 0;
  private previousFramePlayed = false;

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
    const threshold = Math.max(
      0.00045,
      Math.min(this.floor * 2.8, 0.025),
      overlapping ? Math.max(0.004, this.speakerTail * 0.34) : 0,
    );
    const active = rms > threshold;
    if (!active && !overlapping) this.floor += (rms - this.floor) * 0.045;
    this.voicedSeconds = active
      ? Math.min(0.3, this.voicedSeconds + seconds)
      : Math.max(0, this.voicedSeconds - seconds * 0.6);
    this.silenceSeconds = rms > 0.00003 ? 0 : this.silenceSeconds + seconds;
    return {
      active,
      started: this.voicedSeconds >= (overlapping ? 0.18 : 0.075),
      silentInput: this.silenceSeconds >= 5,
      meter: Math.min(1, Math.sqrt(rms * 30)),
    };
  }
}
