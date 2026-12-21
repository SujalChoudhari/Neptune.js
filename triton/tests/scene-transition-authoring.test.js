import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectDestinationMarkers } from "../src/lib/sceneTransitionAuthoring.mjs";

const marker = (name, spawnId, options = {}) => ({
    name,
    transform: {},
    components: [{ type: "SpawnPoint", props: { spawnId } }],
    ...options
});

test("destination markers follow runtime object layers, nested entity activation and ID matching", () => {
    const result = inspectDestinationMarkers({
        layers: [
            { type: "object_layer", entities: [{ children: [marker("Inside", "entry")] }] },
            { type: "parallax", entities: [marker("Other", "entry")] },
            { type: "tilemap", entities: [marker("Ignored", "tilemap")] }
        ],
        entities: [
            { active: false, children: [marker("Hidden child", "entry"), marker("Locked", "locked")] },
            marker("Top", "Entry"),
            marker("Defaulted", undefined),
            marker("Empty", ""),
            marker("No transform", "bad", { transform: undefined }),
        ]
    });
    assert.equal(result.length, 5);
    const lookup = new Map(result.map(record => [record.id, record]));
    assert.deepEqual(lookup.get("entry"), { id: "entry", names: ["Inside", "Other"], inactive: 1, withoutTransform: 0 });
    assert.deepEqual(lookup.get("Entry").names, ["Top"]);
    assert.deepEqual(lookup.get("locked"), { id: "locked", names: [], inactive: 1, withoutTransform: 0 });
    assert.deepEqual(lookup.get("start").names, ["Defaulted"]);
    assert.equal(lookup.get("bad").withoutTransform, 1);
});
