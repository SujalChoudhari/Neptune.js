import { application, Storage } from '../src/neptune.js';

const play = document.getElementById('neptune-play');
const status = document.getElementById('launch-status');
play.onclick = async () => {
    if (play.disabled) return;
    play.disabled = true;
    status.textContent = 'Loading…';
    try {
        const response = await fetch('./project.npt');
        if (!response.ok) throw new Error(`Could not load project.npt (HTTP ${response.status})`);
        let project;
        try {
            project = Storage.DeserializeProject(await response.json());
        } catch (error) {
            throw new Error(`Invalid project manifest project.npt: ${error.message}`, { cause: error });
        }
        document.title = project.name || 'Neptune Game';
        await application.loadScene(project.mainScene);
        application.start();
    } catch (error) {
        status.textContent = error.message;
        play.disabled = false;
    }
};
