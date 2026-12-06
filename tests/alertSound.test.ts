import { afterEach, expect, it, vi } from 'vitest';

/** An AudioContext stand-in: counts the beeps scheduled; its clock is set by the test. */
class FakeAudio {
  static last: FakeAudio;
  state: 'running' | 'suspended' = 'running';
  currentTime = 0;
  beeps = 0;
  destination = {};
  constructor() {
    FakeAudio.last = this;
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
  createOscillator() {
    this.beeps++;
    return { type: '', frequency: { value: 0 }, connect: (g: unknown) => g, start() {}, stop() {} };
  }
  createGain() {
    return {
      gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect: (d: unknown) => d,
    };
  }
}

afterEach(() => vi.unstubAllGlobals());

it('plays the alert sound without a click first, and once for alerts that fire together', async () => {
  vi.stubGlobal('AudioContext', FakeAudio);
  const { playAlertSound } = await import('../src/alerts/notify');

  playAlertSound(); // no click, no unlock: the context is made now
  const audio = FakeAudio.last;
  expect(audio.beeps).toBe(3); // three rising tones

  playAlertSound(); // a second alert in the same moment
  audio.currentTime = 0.3;
  playAlertSound();
  expect(audio.beeps).toBe(3);

  audio.currentTime = 2;
  playAlertSound(); // later: a sound of its own
  expect(audio.beeps).toBe(6);

  audio.state = 'suspended'; // not allowed (a browser before the first click): nothing is put off
  audio.currentTime = 5;
  playAlertSound();
  expect(audio.beeps).toBe(6);
});
