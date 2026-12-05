import assert from "node:assert/strict";
import test from "node:test";
import { AudioMixer } from "../src/proteus/audioMixer.js";

class TestAudio {
    constructor(path) {
        this.src = path;
        this.paused = true;
        this.currentTime = 0;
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
