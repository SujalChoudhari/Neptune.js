# Multiple Scenes

Use the `my-game/` folder and local server from [Step by Step](tutorial-02-Step%20by%20step.html). Keep the same `index.html`. In this example, you'll switch between two scenes created in JavaScript. You don't need Triton or new assets.

## Switch between a yard and a room

Replace `my-game/main.js` with:

```js
import { application, Color, Entity, Scene, SceneManager, Shape, Sprite, Transform, Vector2 } from "../src/neptune.js";

const yard = new Scene("Yard");
const room = new Scene("Room");

function addPlatform(scene, color) {
    const platform = new Entity("Platform");
    platform.AddComponent(new Transform(new Vector2(4, 6)));
    platform.AddComponent(new Shape(Shape.RECTANGLE, {
        width: 5,
        height: 0.5,
        color: Color.FromHex(color),
        outline: null
    }));
    scene.AddChild(platform);
}

addPlatform(yard, 0x477a49);
addPlatform(room, 0xaa6539);

const player = new Entity("Player");
player.AddComponent(new Transform(new Vector2(4, 4)));
player.AddComponent(new Sprite("../examples/emberfall/assets/wanderer-rest.png", 2, 2));
yard.AddChild(player);

application.clearColor = Color.FromHex(0x17212b);

window.addEventListener("keydown", (event) => {
    if (event.repeat) return;

    const destination = event.key === "1" ? yard : event.key === "2" ? room : null;
    if (destination && SceneManager.GetActiveScene() !== destination) {
        SceneManager.LoadScene(destination.id);
    }
});
```

Reload [your game](http://127.0.0.1:8000/my-game/) and click **Play Game**. Neptune starts with the first scene you created, the yard. You should see the wanderer above a green platform. Press **2**: the green platform and wanderer disappear, and the room's orange platform appears. Press **1** to return to the same yard.

## What switches, and what stays

Creating a `Scene` registers it. `SceneManager.LoadScene(id)` switches the main scene and unloads the old main scene from the running game. It doesn't destroy and recreate that scene or carry its entities into the destination. The wanderer still belongs to the yard, which is why it comes back when you return.

Use [SceneManager](SceneManager.html) for the other APIs. `LoadSceneAdditive(id)` adds a scene alongside the current main scene; it doesn't make that scene the main one. The two-room example uses replacement, not additive loading.

These scenes are made in code, not loaded from saved scene files. For the editor workflow, see [Try Triton](tutorial-01-Introduction.html#try-the-triton-editor). To move the wanderer with **A** and **D**, go back to the Step by Step version of `main.js` before following [Inputs](tutorial-05-Inputs.html).
