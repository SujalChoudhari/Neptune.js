# Guide to Neptune: Step by Step

In [Getting Started](tutorial-00-Getting%20Started.html), you drew a sprite in `my-game/`. Keep the same `index.html` and local server. In this step, you'll add a green platform beneath the sprite without installing anything or downloading another asset.

## Entities

An entity groups the components that make up one object. Here, `Player` and `Platform` are separate entities so you can move one without moving the other.

## Scenes

A scene is the root for the entities you want in the game. Creating a `Scene` registers it with Neptune. For this single-scene example, add both entities to it with `scene.AddChild(...)` before pressing **Play Game**.

## Components

A `Transform` sets an entity's position. `Sprite` draws an image, and `Shape` draws a geometric figure, so the platform doesn't need an image file. A shape by itself is visual: it doesn't stop a player or add physics.

## Putting It All Together

Replace `my-game/main.js` with:

```js
import { application, Color, Entity, Scene, Shape, Sprite, Transform, Vector2 } from "../src/neptune.js";

const scene = new Scene("My Game");

const platform = new Entity("Platform");
platform.AddComponent(new Transform(new Vector2(4, 6)));
platform.AddComponent(new Shape(Shape.RECTANGLE, {
    width: 5,
    height: 0.5,
    color: Color.FromHex(0x477a49),
    outline: null
}));
scene.AddChild(platform);

const player = new Entity("Player");
player.AddComponent(new Transform(new Vector2(4, 4)));
player.AddComponent(new Sprite("../examples/emberfall/assets/wanderer-rest.png", 2, 2));
scene.AddChild(player);

application.clearColor = Color.FromHex(0x17212b);
```

Reload [http://127.0.0.1:8000/my-game/](http://127.0.0.1:8000/my-game/) and click **Play Game**. The wanderer should appear above a green rectangle. Change only the player's position to `new Vector2(6, 4)`, then reload and click **Play Game** again. The player moves right; the platform stays in place.

Next: [move the sprite with keyboard input](tutorial-05-Inputs.html). For another runnable example, see [how First Game is put together](https://github.com/SujalChoudhari/Neptune.js/blob/main/docs/tutorials/first-game.md).
