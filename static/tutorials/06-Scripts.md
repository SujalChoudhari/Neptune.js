# Attach a script to an entity

Start with the `my-game/` folder from [Inputs](tutorial-05-Inputs.html). Keep the same HTML, imports, platform and local server. Your player already has a `Walk` behaviour. Add a second one that returns the player to its starting horizontal position when you press **R**.

## Give the player a reset action

In `my-game/main.js`, insert this block after `player.AddComponent(movement)` and before `scene.AddChild(player)`:

```js
const startingX = playerTransform.position.x;
const resetPosition = new Behaviour("Reset Position");

resetPosition.Update = () => {
    if (KeyboardInput.IsKeyPressed(KeyboardInput.KEY_CODE.R)) {
        playerTransform.position.x = startingX;
    }
};

player.AddComponent(resetPosition);
```

`startingX` captures the value before the player starts moving. `Update` checks for a fresh key press on each simulation tick. Unlike `IsKeyDown`, `IsKeyPressed` does not keep firing while the key is held. The final line attaches this behaviour to the player; the platform has neither behaviour.

Reload [your game](http://127.0.0.1:8000/my-game/) and click **Play Game**. Hold **D** to move right, let go, then tap **R**. The sprite should pop back to its starting position. If you keep **R** held and then hold **D**, the sprite should move again. The platform stays still in both cases.

## Which script belongs where?

- [Behaviour](Behaviour_Behaviour.html) is a component you attach to an entity in code. If you want the same logic on another entity, give it a new behaviour instance.
- [ProjectBehaviour](ProjectBehaviour.html) is a component stored in a saved project scene. Its settings point to a project-local JavaScript module under `scripts/`. The inline callbacks in this lesson are part of `main.js`; they are not saved as a project module.
- [Global](Global_.html) registers an instance on the browser’s `window` by its class name. It is not needed for this lesson, where both scripts belong on the player.
