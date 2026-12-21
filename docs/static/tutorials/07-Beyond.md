Give a game an HTML HUD that sends an action and displays the state it gets back. The game side owns the health number; the HUD never changes it directly. This small example uses the shipped HTML UI bridge, without needing a scene or the editor.

## HTML UI bridge

From the same [source checkout](tutorial-00-Getting%20Started.html) as the earlier lessons, create `my-hud/` next to `src/`. Put these two files in `my-hud/`.

`index.html` hosts the game-side state and loads the HUD:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Game-side state</title>
</head>
<body>
  <h1>Game-side state</h1>
  <iframe title="Game HUD"></iframe>
  <script type="module">
    import { createUIBridge } from "../src/ui/bridge.js";

    const frame = document.querySelector("iframe");
    let health = 3;

    frame.addEventListener("load", () => {
      const bridge = createUIBridge({
        parent: frame.contentWindow,
        origin: location.origin,
        targetOrigin: location.origin,
        actions: ["training:hit"]
      });

      const sendHealth = () => bridge.emit("hud:health", { health });
      bridge.onAction("training:hit", () => {
        health = Math.max(0, health - 1);
        sendHealth();
      });
      sendHealth();
    }, { once: true });

    frame.src = "./hud.html";
  </script>
</body>
</html>
```

`hud.html` displays the health and asks the host to apply one hit:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Game HUD</title>
</head>
<body>
  <p role="status">Waiting for health…</p>
  <button type="button" disabled>Take a hit</button>
  <script type="module">
    import { installHTMLUI } from "../src/ui/bridge.js";

    const ui = installHTMLUI({ actions: ["training:hit"], events: ["hud:health"] });
    const status = document.querySelector('[role="status"]');
    const button = document.querySelector("button");

    ui.on("hud:health", ({ health }) => {
      status.textContent = "Health: " + health;
      button.disabled = health === 0;
    });
    button.addEventListener("click", () => ui.emit("training:hit", {}));
  </script>
</body>
</html>
```

From the repository root, run `node scripts/serve.js` if it isn't already running. Open [http://127.0.0.1:8000/my-hud/](http://127.0.0.1:8000/my-hud/) and check that **Health: 3** appears. Press **Take a hit** three times. At zero, the button becomes disabled. Reloading resets the example to three because it keeps state only in memory.

Both files are served from the same origin in this example. Use exact HTTP or HTTPS origins, not wildcards, and list only the action and event names your interface needs. If you attach a bridge to a screen that you repeatedly mount and remove, call its `destroy()` method during cleanup.

## Where to go next

- See the [bridge API](ui_bridge.js.html) for message validation and keyboard navigation, or the [HTML UI source example](https://github.com/SujalChoudhari/Neptune.js/tree/main/examples/html-ui) for nine screen layouts.
- See the [Sprite](Sprite.html) and [AudioMixer](AudioMixer.html) references for rendering and audio.
- [Play Emberfall Expedition](emberfall/adventure.html) to see an in-game HUD alongside movement, quests, and combat.


## December 2026 project snapshot

The playable Emberfall Expedition and beginner docs are staying online while development is paused. If you’re building from source, Triton can now link walk-through doors, check saved scenes and their linked assets before browser export, and undo or redo attaching a saved tilemap. Authored HUD layouts can opt in to fitting narrow viewports. A fresh Windows package and an independent second-village authoring test are not part of this snapshot.
