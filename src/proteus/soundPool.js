import { getResourceReferenceTarget, ResourceReferenceError } from "../core/scene.js";

function normalizeGain(value) {
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

/**
 * SoundPool manages pooled sound effects for efficient playback.
 * Creates multiple instances of the same sound for overlapping play.
 * @class SoundPool
 */
export class SoundPool {
    /**
     * @param {string} path - Audio file path.
    * @param {number} poolSize - Number of audio instances to pool.
     */
    constructor(path, poolSize = 5) {
        this.path = getResourceReferenceTarget(path, "audio", "soundPool.path");
        if (!Number.isInteger(poolSize) || poolSize <= 0) {
            throw new ResourceReferenceError("audio", path, "soundPool.poolSize", "pool size must be a positive integer", "a positive integer pool size");
        }
        this.pool = [];
        this.currentIndex = 0;
        this.volume = 1.0;

        for (let i = 0; i < poolSize; i++) {
            const audio = new Audio(this.path);
            audio.volume = this.volume;
            this.pool.push(audio);
        }
    }

    /**
     * Play the sound effect.
     * @param {number} volumeMultiplier - Volume multiplier (clamped to 0–1; non-finite values mute).
     */
    play(volumeMultiplier = 1.0) {
        const audio = this.pool[this.currentIndex];
        audio.currentTime = 0;
        audio.volume = this.volume * normalizeGain(volumeMultiplier);
        audio.play().catch(() => { });

        this.currentIndex = (this.currentIndex + 1) % this.pool.length;
    }

    /**
     * Set base volume for all sounds in pool.
     * @param {number} vol - Base volume (clamped to 0–1; non-finite values mute).
     */
    setVolume(vol) {
        this.volume = normalizeGain(vol);
    }

    /**
     * Stop all instances.
     */
    stopAll() {
        for (const audio of this.pool) {
            audio.pause();
            audio.currentTime = 0;
        }
    }
}
