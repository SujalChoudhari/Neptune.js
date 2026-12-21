import { Component } from "../components/component.js";
import { BoxCollider } from "../components/boxCollider.js";
import { Transform, getEntityWorldPosition } from "../components/transform.js";
import { SceneTransition } from "../components/sceneTransition.js";
import { SceneManager } from "../core/sceneManager.js";
import { isEntityActive } from "../core/entity.js";
import { Collider } from "./collider.js";
import { Body } from "./body.js";

/** Adapt the engine's legacy BoxCollider dimensions to Nereid's overlap contract. */
export function boxColliderToCollider(box, options = {}) {
    if (!(box instanceof BoxCollider)) throw new TypeError("boxColliderToCollider requires a BoxCollider");
    const { width, height } = { width: box.size?.x, height: box.size?.y };
    const offsetX = box.offset?.x ?? 0;
    const offsetY = box.offset?.y ?? 0;
    if (![width, height, offsetX, offsetY].every(Number.isFinite) || width <= 0 || height <= 0) {
        throw new TypeError("BoxCollider must have positive finite dimensions and finite offsets");
    }

    let scaleX = 1, scaleY = 1;
    if (options.applyScale !== false && box.entity) {
        let current = box.entity;
        while (current) {
            const transform = current.GetComponent?.(Transform);
            if (transform?.scale) {
                scaleX *= Math.abs(transform.scale.x);
                scaleY *= Math.abs(transform.scale.y);
            }
            current = current.parent;
        }
    }

    const effectiveWidth = width * scaleX;
    const effectiveHeight = height * scaleY;
    const effectiveOffsetX = offsetX * scaleX;
    const effectiveOffsetY = offsetY * scaleY;

    const collider = new Collider(effectiveWidth, effectiveHeight, effectiveOffsetX - effectiveWidth / 2, effectiveOffsetY - effectiveHeight / 2, {
        role: options.role ?? box.role ?? (box.isTrigger ? "trigger" : "solid"),
        layer: options.layer ?? box.layer ?? box.properties?.layer ?? 1,
        mask: options.mask ?? box.mask ?? box.properties?.mask ?? 0xffffffff
    });
    collider.enabled = options.enabled ?? (box.enabled !== false && box.properties?.enabled !== false);
    collider.entity = box.entity;
    return collider;
}

export function collidersForEntity(entity, options = {}) {
    const result = [];
    if (!entity) return result;
    const body = entity.GetComponent?.(Body);
    const bodyEnabled = body ? body.enabled !== false : true;
    for (const component of entity.components ?? []) {
        if (component instanceof Collider) {
            if (!bodyEnabled) {
                const clone = Object.create(component);
                clone.enabled = false;
                result.push(clone);
            } else {
                result.push(component);
            }
        } else if (component instanceof BoxCollider) {
            const adapted = boxColliderToCollider(component, options);
            if (!bodyEnabled) adapted.enabled = false;
            result.push(adapted);
        }
    }
    return result;
}

function collectSceneEntries(scene, excludedEntity) {
    const entries = [];
    const visit = entity => {
        if (!isEntityActive(entity)) return;
        if (entity !== excludedEntity) {
            const transform = entity.GetComponent?.(Transform);
            if (transform) for (const collider of collidersForEntity(entity)) entries.push({ entity, collider, x: transform.position.x, y: transform.position.y });
        }
        for (const child of entity.children ?? []) visit(child);
    };
    for (const child of scene?.children ?? []) visit(child);
    return entries;
}

/**
 * Configurable top-down movement in world units per second. Movement resolves
 * X and Y separately against solid Nereid colliders, including adapted legacy
 * BoxCollider components, and subdivides travel to prevent tunneling.
 */
export class TopDownController extends Component {
    #pendingDoor = null;

    constructor({ speed = 4, maxSubstep = 0.2, collider = null, obstacles = null } = {}) {
        super();
        if (!Number.isFinite(speed) || speed < 0) throw new TypeError("TopDownController speed must be finite and non-negative");
        if (!Number.isFinite(maxSubstep) || maxSubstep <= 0) throw new TypeError("maxSubstep must be positive and finite");
        if (collider !== null && !(collider instanceof Collider) && !(collider instanceof BoxCollider)) throw new TypeError("collider must be a Nereid Collider or BoxCollider");
        if (collider instanceof Collider && collider.role !== "solid") throw new TypeError("TopDownController requires a solid movement collider");
        if (obstacles !== null && !Array.isArray(obstacles)) throw new TypeError("obstacles must be an array of collider entries");
        this.speed = speed;
        this.maxSubstep = maxSubstep;
        this.collider = collider;
        this.obstacles = obstacles;
    }

    /** Move by a direction vector and elapsed seconds; returns the final position. */
    move(direction, deltaTime, obstacles = this.obstacles) {
        if (!direction || !Number.isFinite(direction.x) || !Number.isFinite(direction.y)) throw new TypeError("direction must have finite x and y");
        if (!Number.isFinite(deltaTime) || deltaTime < 0) throw new TypeError("deltaTime must be finite and non-negative");
        if (obstacles !== null && !Array.isArray(obstacles)) throw new TypeError("obstacles must be an array or null");
        const transform = this.entity?.GetComponent?.(Transform);
        if (!transform) throw new Error("TopDownController requires an entity with Transform");
        let collider = this.collider ?? collidersForEntity(this.entity).find(item => item.role === "solid") ?? null;
        if (collider instanceof BoxCollider) collider = boxColliderToCollider(collider);
        if (!(collider instanceof Collider)) collider = new Collider(0.5, 0.5, -0.25, -0.25);

        const magnitude = Math.hypot(direction.x, direction.y);
        if (magnitude === 0 || deltaTime === 0 || this.speed === 0) return { x: transform.position.x, y: transform.position.y };
        const normalized = magnitude > 1 ? { x: direction.x / magnitude, y: direction.y / magnitude } : direction;
        const dx = normalized.x * this.speed * deltaTime;
        const dy = normalized.y * this.speed * deltaTime;
        const automatic = obstacles === null ? collectSceneEntries(SceneManager.GetActiveScene(), this.entity) : null;
        const entries = obstacles ?? automatic;
        const doors = automatic && !this.#pendingDoor ? automatic.flatMap(entry => {
            const transition = entry.entity.GetComponent(SceneTransition);
            const config = transition?.properties;
            if (config?.trigger !== "enter" || typeof config.targetScene !== "string" || !config.targetScene.trim()
                || transition.triggerCollider !== entry.collider || !entry.collider.enabled
                || !(collider.mask & entry.collider.layer) || !(entry.collider.mask & collider.layer)) return [];
            const { x, y } = getEntityWorldPosition(entry.entity);
            return [{ collider: entry.collider, x, y, transition }];
        }) : [];
        const allEntries = entries.map(entry => {
            if (entry instanceof Collider || entry instanceof BoxCollider) return { collider: entry instanceof BoxCollider ? boxColliderToCollider(entry) : entry, x: entry.entity?.GetComponent?.(Transform)?.position.x ?? 0, y: entry.entity?.GetComponent?.(Transform)?.position.y ?? 0, entity: entry.entity };
            if (!entry || !Number.isFinite(entry.x) || !Number.isFinite(entry.y)) throw new TypeError("Obstacle entries require finite x/y and a collider");
            const obstacle = entry.collider instanceof BoxCollider ? boxColliderToCollider(entry.collider) : entry.collider;
            if (!(obstacle instanceof Collider)) throw new TypeError("Obstacle entries require a Nereid Collider or BoxCollider");
            return { ...entry, collider: obstacle };
        }).filter(entry => entry.collider.enabled && entry.collider.role === "solid" && entry.entity !== this.entity
            && isEntityActive(entry.entity ?? entry.collider.entity)
            && (((collider.mask & entry.collider.layer) >>> 0) !== 0)
            && (((entry.collider.mask & collider.layer) >>> 0) !== 0));

        const maxStep = Math.min(this.maxSubstep, collider.width / 2, collider.height / 2);
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / maxStep));
        if (steps > 256) throw new RangeError("TopDownController movement exceeds the safe 256-substep limit");
        const stepX = dx / steps, stepY = dy / steps;
        let x = transform.position.x, y = transform.position.y;
        const overlaps = (candidateX, candidateY) => allEntries.some(entry =>
            collider.overlaps(entry.collider, candidateX, candidateY, entry.x, entry.y));

        let entered = null;
        for (let index = 0; index < steps; index++) {
            const oldX = x, oldY = y;
            const nextX = x + stepX;
            if (!overlaps(nextX, y)) x = nextX;
            const nextY = y + stepY;
            if (!overlaps(x, nextY)) y = nextY;
            entered = doors.find(door =>
                !collider.overlaps(door.collider, oldX, oldY, door.x, door.y)
                && collider.overlaps(door.collider, x, y, door.x, door.y));
            if (entered) break;
        }
        transform.position.x = x;
        transform.position.y = y;
        if (entered) {
            this.#pendingDoor = entered.transition.activateOnEnter(this.entity).finally(() => {
                this.#pendingDoor = null;
            });
        }
        return { x, y };
    }
}
