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

test("stopping music cancels the fade and immediately stops both tracks", ({ mock }) => {
    mock.timers.enable({ apis: ["setInterval"] });
    const music = new AudioMixer().music;
    music.addTrack("town", "town.wav");
    music.addTrack("dungeon", "dungeon.wav");
    music.play("town");
    music.play("dungeon");
    mock.timers.tick(50);
    assert.equal(music.tracks.town.paused, false);
    music.stop();
    for (const track of Object.values(music.tracks)) {
        assert.equal(track.paused, true);
        assert.equal(track.currentTime, 0);
        assert.equal(track.volume, 0);
    }
    for (let i = 0; i < 20; i++) mock.timers.tick(50);
    assert.equal(music.currentTrack, null);
    assert.ok(Object.values(music.tracks).every(track => track.paused && track.volume === 0));
});

test("returning to a fading-out track cannot let the old fade stop it", ({ mock }) => {
    mock.timers.enable({ apis: ["setInterval"] });
    const music = new AudioMixer().music;
    music.addTrack("town", "town.wav");
    music.addTrack("dungeon", "dungeon.wav");
    music.play("town");
    music.play("dungeon");
    for (let i = 0; i < 5; i++) mock.timers.tick(50);
    const before = music.tracks.dungeon.volume;
    music.play("town");
    mock.timers.tick(50);
    assert.ok(music.tracks.dungeon.volume <= before);
    const incomingGain = music.tracks.town.volume;
    music.setVolume(0.25);
    assert.equal(music.tracks.town.volume, incomingGain / 2);
    for (let i = 0; i < 19; i++) mock.timers.tick(50);
    assert.equal(music.currentTrack, music.tracks.town);
    assert.equal(music.tracks.town.paused, false);
    assert.equal(music.tracks.town.volume, 0.25);
    assert.equal(music.tracks.dungeon.paused, true);
});

test("malformed music gain mutes without interrupting the crossfade or later playback", ({ mock }) => {
    mock.timers.enable({ apis: ["setInterval"] });
    const music = new AudioMixer().music;
    music.addTrack("town", "town.wav");
    music.addTrack("dungeon", "dungeon.wav");
    music.setVolume(NaN);
    music.play("town");
    assert.equal(music.tracks.town.volume, 0);
    music.setVolume(0.6);
    music.play("dungeon");
    for (let i = 0; i < 5; i++) mock.timers.tick(50);
    music.setVolume(NaN);
    assert.deepEqual(Object.values(music.tracks).map(track => track.volume), [0, 0]);
    for (let i = 0; i < 5; i++) mock.timers.tick(50);
    music.setVolume(0.8);
    assert.deepEqual(Object.values(music.tracks).map(track => track.volume), [0.4, 0.4]);
    for (let i = 0; i < 10; i++) mock.timers.tick(50);
    assert.equal(music.tracks.dungeon.volume, 0.8);
    assert.equal(music.tracks.town.paused, true);
    music.stop();
});

test("replaying the same track retries browser-rejected playback without restarting an active track", async () => {
    const mixer = new AudioMixer();
    mixer.addMusic("town", "town.wav");
    const track = mixer.music.tracks.town;
    let attempts = 0;
    track.play = async function () {
        if (++attempts === 1) throw new Error("Browser rejected playback");
        this.paused = false;
    };
    mixer.playMusic("town");
    await Promise.resolve();
    assert.equal(track.paused, true);
    assert.equal(mixer.music.currentTrack, track);
    mixer.playMusic("town");
    assert.equal(track.paused, false);
    assert.equal(track.volume, 0.5);
    track.currentTime = 8;
    mixer.playMusic("town");
    assert.equal(attempts, 2);
    assert.equal(track.currentTime, 8);
    mixer.stopMusic();
});

test("mixer settings normalize invalid gain without persisting NaN", () => {
    const { mixer, old } = mixerWithPlayingEffect();
    mixer.addMusic("town", "town.wav");
    mixer.playMusic("town");
    const track = mixer.music.currentTrack;
    track.currentTime = 4;
    mixer.setMasterVolume(NaN);
    assert.equal(mixer.masterVolume, 0);
    assert.equal(track.volume, 0);
    assert.equal(track.currentTime, 4);
    assert.equal(track.paused, false);
    mixer.playSound("hit");
    assert.equal(old.pool[0].volume, 0);

    mixer.setMasterVolume(0.75);
    assert.equal(track.volume, 0.375);
    mixer.setChannelVolume("sfx", Infinity);
    assert.equal(mixer.channels.sfx.volume, 0);
    mixer.playSound("hit");
    assert.equal(old.pool[1].volume, 0);
    mixer.setChannelVolume("sfx", 2);
    mixer.playSound("hit");
    assert.equal(old.pool[0].volume, 0.75);
    assert.equal(track.volume, 0.375);
    mixer.stopMusic();
});
