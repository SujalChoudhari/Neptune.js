# Systems and Managers

In [Step by Step](tutorial-02-Step%20by%20step.html), the sprite moves but the platform doesn't. Follow that movement through Neptune: a behaviour changes the player's transform, and the next draw uses the new position. The sprite and the platform don't need separate game loops.

## Rendering System

The browser runtime draws the loaded scenes to a **Canvas 2D** context. A `Sprite` supplies an image and a `Shape` supplies a drawable shape; the entity's transform places it in the world. A scene camera, if present, changes how the world appears on screen without moving the entities.

The application advances simulation in fixed steps and draws once per browser animation frame. A frame can contain zero or several simulation steps. An entity that moves in `Update(dt)` changes world state, not pixels directly; its renderable draws the resulting state.

## Input System

Browser events update shared input trackers. In the [Inputs lesson](tutorial-05-Inputs.html), the walking behaviour checks `KeyboardInput.IsKeyDown` each simulation step. That's why holding D keeps moving the player. Use `IsKeyPressed` for a one-shot action such as resetting the sprite with R. The same lesson also covers mouse and touch.

If a sprite is visible but won't move, check that the game is playing, that the movement behaviour is attached to that entity, and that it reads the key you expect.

## SceneManager System

A `Scene` groups entities. `SceneManager` tracks the main scene and any scenes loaded additively. Creating a scene doesn't draw it: it has to be loaded. Switching the main scene unloads the previous main scene; additive scenes can remain loaded.

In [Multiple Scenes](tutorial-04-Multiple%20Scenes.html), you can switch between a yard and a room and see how a transition can keep the same player entity while the rest of the scene changes.

## Scripting System - Behaviour Scripts

Attach a `Behaviour` to the entity it controls. In the starter project, only the player has `Walk`, so the green platform stays still. `Update(dt)` runs on simulation steps for enabled behaviours on active entities in loaded scenes; `dt` is the step duration in seconds. [Scripts](tutorial-06-Scripts.html) adds a second behaviour and explains when to use a saved `ProjectBehaviour` instead.

## Scripting System - Global Script

The [Global API](Global_.html) registers an instance by class name on the browser's `window`. You don't need it for this starter project: movement belongs to the player, and a shared helper can be a regular JavaScript module rather than a browser global.
