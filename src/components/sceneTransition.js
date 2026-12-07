import { Component } from "./component.js";
import { SceneManager } from "../core/sceneManager.js";
import { isEntityActive } from "../core/entity.js";
import { SpawnPoint } from "./spawnPoint.js";
import { Transform, getEntityWorldPosition } from "./transform.js";
import { Vector2 } from "../math/vec2.js";

const SPAWN_FACING_ROTATION = Object.freeze({
    right: 0,
    down: Math.PI / 2,
    left: Math.PI,
    up: -Math.PI / 2
});

function findSpawnPoint(scene, spawnId) {
    const pending = [...scene.children];
    while (pending.length > 0) {
        const entity = pending.shift();
        if (!isEntityActive(entity)) continue;
        const marker = entity.components.find(component => component instanceof SpawnPoint && component.properties.spawnId === spawnId);
        if (marker) return { entity, marker };
        pending.unshift(...entity.children);
    }
    return null;
}

/** Serializable destination and trigger settings for an authored scene transition. */
export class SceneTransition extends Component {
    #triggerCollider = null;

    get triggerCollider() { return this.#triggerCollider; }

    constructor(entity = null) {
        super(entity);
        this._properties = { targetScene: "", spawnPoint: "", trigger: "enter" };
        this._pendingActor = null;
        this._pendingTransition = null;
        this._unbindTrigger = null;
        this.lastActivation = null;
        this.lastError = null;
    }

    destroy() {
        this._unbindTrigger?.();
        this._unbindTrigger = null;
        this.#triggerCollider = null;
        super.destroy();
    }

    /** Bind enter-mode activation to the authored TriggerCollider's overlap events. */
    bindTrigger(collider) {
        if (!collider || collider.role !== "trigger" || typeof collider.on !== "function") return false;
        this._unbindTrigger?.();
        this.#triggerCollider = collider;
        this._unbindTrigger = collider.on("enter", payload => this.activateOnEnter(payload.otherEntity));
        return true;
    }

    /** Record an enter activation and capture failures for diagnostics. */
    activateOnEnter(actor) {
        this.lastActivation = this.OnTriggerEnter(actor).catch(error => {
            this.lastError = error;
            return false;
        });
        return this.lastActivation;
    }

    /** Activate an enter-mode transition for the entity that entered its trigger. */
    OnTriggerEnter(actor) {
        if (this.properties.trigger !== "enter") return Promise.resolve(false);
        return this.#transitionActor(actor);
    }

    /** Activate an interact-mode transition from a gameplay interaction/input handler. */
    Interact(actor) {
        if (this.properties.trigger !== "interact") return Promise.resolve(false);
        return this.#transitionActor(actor);
    }

    #transitionActor(actor) {
        if (!actor || typeof actor.GetComponent !== "function" || !Array.isArray(actor.children)) return Promise.resolve(false);
        if (this._pendingTransition) {
            return this._pendingActor === actor ? this._pendingTransition : Promise.resolve(false);
        }

        this.lastError = null;
        const transition = this.#loadAndTransfer(actor).finally(() => {
            this._pendingActor = null;
            this._pendingTransition = null;
        });
        this._pendingActor = actor;
        this._pendingTransition = transition;
        return transition;
    }

    async #loadAndTransfer(actor) {
        const targetScene = this.properties.targetScene;
        if (typeof targetScene !== "string" || targetScene.trim() === "") return false;

        const source = SceneManager.GetActiveScene();
        const previousParent = actor.parent ?? null;
        const { SceneLoader } = await import("../core/sceneLoader.js");
        // Like project scripts, authored scene paths are project-relative in Triton.
        const reference = globalThis.__neptuneProjectResources && !targetScene.startsWith("/")
            ? `/${targetScene}` : targetScene;
        const candidate = await SceneLoader.load(reference);
        if (!candidate) return false;
        // Revisiting an authored ID reuses its runtime instance, without keeping
        // duplicate registrations or resetting a room's live state.
        const destination = SceneManager.GetScene(candidate.id);
        const discardCandidate = () => {
            if (SceneManager.removeScene(candidate)) candidate.destroy();
        };
        const stale = SceneManager.GetActiveScene() !== source || (actor.parent ?? null) !== previousParent
            || !this.properties;
        if (candidate !== destination || stale || destination === source) discardCandidate();
        if (stale || !destination || destination === source) return false;
        const actorTransform = actor.GetComponent(Transform);
        const previousPosition = actorTransform
            ? new Vector2(actorTransform.position.x, actorTransform.position.y)
            : null;
        const previousRotation = actorTransform?.rotation;
        let committed = false;

        try {
            const spawnId = this.properties.spawnPoint;
            if (typeof spawnId === "string" && spawnId !== "") {
                const spawn = findSpawnPoint(destination, spawnId);
                const position = getEntityWorldPosition(spawn?.entity);
                if (!position || !actorTransform) return false;
                actorTransform.position = position;
                const rotation = SPAWN_FACING_ROTATION[spawn.marker.properties.facing];
                if (rotation !== undefined) actorTransform.rotation = rotation;
            }

            if (!SceneManager.TransitionToScene(destination.id, [actor])) return false;
            committed = true;
            return true;
        } finally {
            if (!committed) {
                if (SceneManager.GetActiveScene() === destination && source) {
                    try {
                        SceneManager.LoadScene(source.id);
                    } catch (error) {
                        this.lastError ??= error;
                    }
                }

                if (actorTransform && previousPosition) {
                    actorTransform.position = previousPosition;
                    actorTransform.rotation = previousRotation;
                }
                if (actor.parent !== previousParent) {
                    const currentParent = actor.parent;
                    if (currentParent && Array.isArray(currentParent.children)) {
                        const actorIndex = currentParent.children.indexOf(actor);
                        if (actorIndex !== -1) currentParent.children.splice(actorIndex, 1);
                    }
                    if (previousParent && Array.isArray(previousParent.children)) {
                        previousParent.AddChild(actor);
                    } else {
                        actor.parent = previousParent;
                    }
                }
                try {
                    if (destination === candidate) discardCandidate();
                } catch (error) {
                    this.lastError ??= error;
                }
            }
        }
    }
}