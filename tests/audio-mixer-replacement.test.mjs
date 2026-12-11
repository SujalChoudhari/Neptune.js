import assert from "node:assert/strict";
import test from "node:test";
import { AudioMixer } from "../src/proteus/audioMixer.js";
import { SoundPool } from "../src/proteus/soundPool.js";

class TestAudio {
    constructor(path) {
        this.src = path;
        this.paused = true;
        this.currentTime = 0;
    }

    get volume() { return this.gain; }
    set volume(gain) {
        if (!Number.isFinite(gain) || gain < 0 || gain > 1) throw new RangeError("invalid playback gain");
        this.gain = gain;
    }

    async play() { this.paused = false; }
    pause() { this.paused = true; }
}

function mixerWithPlayingEffect() {
    const mixer = new AudioMixer();
    mixer.addSound("hit", "hit.wav", 2);
    mixer.playSound("hit");
    mixer.playSound("hit");
    const old = mixer.sounds.hit;
    assert.ok(old.pool.every(voice => !voice.paused));
    return { mixer, old };
}

globalThis.Audio = TestAudio;

test("replacing an effect stops every old voice and preserves the new limit", () => {
    const { mixer, old } = mixerWithPlayingEffect();
    mixer.addSound("hit", "new-hit.wav", 1);
    assert.ok(old.pool.every(voice => voice.paused && voice.currentTime === 0));
    const replacement = mixer.sounds.hit;
    assert.equal(replacement.pool.length, 1);
    for (let i = 0; i < 10; i++) mixer.playSound("hit");
    assert.equal(replacement.pool[0].src, "new-hit.wav");
    assert.equal(replacement.pool[0].paused, false);
    assert.ok(old.pool.every(voice => voice.paused));
});

test("invalid replacement preserves the existing pool and its playback", () => {
    const { mixer, old } = mixerWithPlayingEffect();
    assert.throws(() => mixer.addSound("hit", "new-hit.wav", 0), /positive integer/);
    assert.equal(mixer.sounds.hit, old);
    assert.ok(old.pool.every(voice => !voice.paused));
});

test("sound pool bounds per-play gain and recovers after a malformed volume", () => {
    const pool = new SoundPool("hit.wav", 2);
    pool.setVolume(0.8);
    pool.play(2);
    pool.play(-1);
    assert.deepEqual(pool.pool.map(voice => voice.volume), [0.8, 0]);
    pool.play(NaN);
    assert.equal(pool.pool[0].volume, 0);
    pool.setVolume(NaN);
    pool.play();
    assert.equal(pool.pool[1].volume, 0);
    pool.setVolume(0.6);
    pool.play(0.5);
    assert.equal(pool.pool[0].volume, 0.3);
});
