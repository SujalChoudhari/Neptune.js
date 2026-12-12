Start with the Neptune.js source to draw your first sprite in a browser. You don't need to install the editor or any npm dependencies for this tutorial. You do need Node.js 24 LTS to run the included local server.

## Get the source

Clone the repository and open its root folder:

```sh
git clone https://github.com/SujalChoudhari/Neptune.js.git
cd Neptune.js
```

If you don't have Git, [download the main branch as a ZIP](https://github.com/SujalChoudhari/Neptune.js/archive/refs/heads/main.zip). Extract it and open the folder containing `src/`, `scripts/` and `examples/`.

The [npm package](https://www.npmjs.com/package/@sujalchoudhari/neptune-js) is a separately versioned distribution. The paths below are for the source checkout or source ZIP, not an npm install.

## Run the existing example

From the source folder, run:

```sh
node scripts/serve.js
```

Open [http://127.0.0.1:8000/examples/first-game/](http://127.0.0.1:8000/examples/first-game/) and click **Play Game**. You should see a yellow player shape above a green floor. Keep the server running. Don't double-click an HTML file to open it: the browser needs HTTP to load the JavaScript modules.

## Draw your first sprite

Create a folder called `my-game` directly inside the source folder, next to `src/`. Save these two files in `my-game/`.

`index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>My Neptune game</title>
  </head>
  <body>
    <div id="neptune-gamepage">My first sprite</div>
    <script type="module" src="./main.js"></script>
  </body>
</html>
```

`main.js`:

```js
import { application, Color, Entity, Scene, Sprite, Transform, Vector2 } from "../src/neptune.js";

const scene = new Scene("My Game");
const player = new Entity("Player");
player.AddComponent(new Transform(new Vector2(4, 4)));
player.AddComponent(new Sprite("../examples/emberfall/assets/wanderer-rest.png", 2, 2));
scene.AddChild(player);
application.clearColor = Color.FromHex(0x17212b);
```

Open [http://127.0.0.1:8000/my-game/](http://127.0.0.1:8000/my-game/) and click **Play Game**. The Emberfall wanderer sprite appears on a dark background. To move it, change the two numbers in `new Vector2(4, 4)`, reload the page, and click **Play Game** again.

If you get a 404, check that `my-game/` is next to `src/` inside the folder from which you started the server. If the page loads but stays blank, open the browser console and check the module and image paths first.

Prefer a visual editor? [Try Triton](tutorial-01-Introduction.html#try-the-triton-editor). This browser tutorial can be completed without it.

Next: [read how the first-game example is put together](https://github.com/SujalChoudhari/Neptune.js/blob/main/docs/tutorials/first-game.md), or [play Emberfall Expedition](emberfall/adventure.html).
