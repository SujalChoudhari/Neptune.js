/**
 * MusicManager handles background music with crossfading.
 * @class MusicManager
 */
export class MusicManager {
    #fade = null;

    constructor() {
        this.tracks = {}; // { name: HTMLAudioElement }
        this.currentTrack = null;
        this.volume = 0.5;
        this.fadeTime = 1.0;
        this._fading = false;
    }

    /**
     * Register a music track.
     * @param {string} name - Track name.
     * @param {string} path - Audio file path.
     * @param {boolean} loop - Whether to loop.
     */
    addTrack(name, path, loop = true) {
        const audio = new Audio(path);
        audio.loop = loop;
        audio.volume = 0;
        this.tracks[name] = audio;
    }

    /**
     * Play a track with optional crossfade.
     * @param {string} name - Track name.
     * @param {boolean} crossfade - Enable crossfade.
     */
    play(name, crossfade = true) {
        const newTrack = this.tracks[name];
        if (!newTrack) {
            console.warn(`Track "${name}" not found`);
            return;
        }

        if (this.currentTrack === newTrack) {
            // A browser may reject playback before a user gesture; let a later request retry.
            if (newTrack.paused) newTrack.play().catch(() => { });
            return;
        }
        this.#cancelFade();

        if (crossfade && this.currentTrack) {
            this._crossfade(newTrack);
        } else {
            if (this.currentTrack) {
                this.#stopTrack(this.currentTrack);
            }
            newTrack.volume = this.volume;
            newTrack.play().catch(() => { });
            this.currentTrack = newTrack;
        }
    }

    /**
     * Crossfade between tracks.
     * @private
     */
    _crossfade(newTrack) {
        const oldTrack = this.currentTrack;
        const fadeSteps = 20;
        const stepTime = (this.fadeTime * 1000) / fadeSteps;
        const fade = {
            oldTrack, newTrack, progress: 0, timer: null,
            oldLevel: this.volume > 0 ? oldTrack.volume / this.volume : 1
        };

        newTrack.volume = 0;
        newTrack.play().catch(() => { });
        this.currentTrack = newTrack;
        this.#fade = fade;
        this._fading = true;
        let step = 0;
        fade.timer = setInterval(() => {
            if (this.#fade !== fade) return;
            fade.progress = ++step / fadeSteps;
            this.#applyFade(fade);
            if (step >= fadeSteps) this.#cancelFade();
        }, stepTime);
    }

    #applyFade(fade) {
        fade.oldTrack.volume = this.volume * fade.oldLevel * (1 - fade.progress);
        fade.newTrack.volume = this.volume * fade.progress;
    }

    #stopTrack(track) {
        track.pause();
        track.currentTime = 0;
        track.volume = 0;
    }

    #cancelFade() {
        const fade = this.#fade;
        if (!fade) return;
        this.#fade = null;
        this._fading = false;
        clearInterval(fade.timer);
        this.#stopTrack(fade.oldTrack);
    }

    /**
     * Stop current track.
     */
    stop() {
        this.#cancelFade();
        if (this.currentTrack) {
            this.#stopTrack(this.currentTrack);
            this.currentTrack = null;
        }
    }

    /**
     * Set master volume. Non-finite values mute without interrupting playback.
     * @param {number} vol - Volume (0 to 1).
     */
    setVolume(vol) {
        this.volume = Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 0;
        if (this.#fade) this.#applyFade(this.#fade);
        else if (this.currentTrack) this.currentTrack.volume = this.volume;
    }
}
