# User Inputs Management with KeyboardInput, MouseInput, and TouchInput

## Move the first sprite with the keyboard

Start with the `my-game/` folder from [Step by Step](tutorial-02-Step%20by%20step.html). Keep the same HTML, platform and local server. In `my-game/main.js`, replace the import line with:

```js
import { application, Behaviour, Color, Entity, KeyboardInput, Scene, Shape, Sprite, Transform, Vector2 } from "../src/neptune.js";
```

Insert this block just above `scene.AddChild(player)`:

```js
const movement = new Behaviour("Walk");
const playerTransform = player.GetComponent(Transform);

movement.Update = (dt) => {
    const { A, D } = KeyboardInput.KEY_CODE;
    const left = Number(KeyboardInput.IsKeyDown(A));
    const right = Number(KeyboardInput.IsKeyDown(D));
    playerTransform.position.x += (right - left) * 3 * dt;
};

player.AddComponent(movement);
```

Reload [your game](http://127.0.0.1:8000/my-game/), click **Play Game**, then hold **A** or **D** to move left or right. Release the key to stop. The platform stays put because only the player has this behaviour.

`Update` receives the time step in seconds, so multiplying by `dt` gives movement at three world units per second rather than three units per frame. This example moves the transform directly; it does not add collision or gravity.

### Keyboard states

Use `IsKeyDown` for held actions like walking, and `IsKeyPressed` or `IsKeyReleased` for actions that should happen once when a key goes down or up. See the [KeyboardInput reference](KeyboardInput.html) for more.

Next: [attach a second behaviour and reset the sprite with R](tutorial-06-Scripts.html).

## MouseInput

The `MouseInput` class allows you to manage mouse input events.

### Methods:

- `static IsButtonUp(button)`: Checks if a mouse button is up.
- `static IsButtonDown(button)`: Checks if a mouse button is down.
- `static IsClicked(button)`: Checks if a mouse button was clicked.
- `static GetPosition()`: Retrieves the current mouse position.

```javascript
if (MouseInput.IsButtonDown(MouseInput.BUTTON.LEFT)) {
    // Perform action while left mouse button is down.
}

if (MouseInput.IsClicked(MouseInput.BUTTON.RIGHT)) {
    // Perform action on right mouse button click.
}

const mousePosition = MouseInput.GetPosition();
console.log(`Mouse position: x=${mousePosition.x}, y=${mousePosition.y}`);
```

## TouchInput

The `TouchInput` class provides methods to handle touch input events.

### Methods:

- `static GetTouchCount()`: Returns the number of active touches.
- `static GetTouch(index)`: Retrieves information about a specific touch.
- `static IsTouchActive(index)`: Checks if a touch with a specific index is active.

```javascript
const touchCount = TouchInput.GetTouchCount();
for (let i = 0; i < touchCount; i++) {
    const touch = TouchInput.GetTouch(i);
    if (TouchInput.IsTouchActive(i)) {
        console.log(`Touch ${i}: x=${touch.x}, y=${touch.y}`);
    }
}
```
