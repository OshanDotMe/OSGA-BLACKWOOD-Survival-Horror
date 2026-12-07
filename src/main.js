import './styles.css';
import { Game } from './core/Game.js';
import { installAssets } from './assets/install.js';

try {
  window.game = new Game();
  installAssets(window.game).catch(err => console.error('Asset install failed', err));
} catch (err) {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend',
    '<div class="screen"><h2>Could not start</h2><p>Your browser could not start WebGL. Enable hardware acceleration and reload.</p></div>');
}