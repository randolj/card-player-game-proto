import './styles.css';

import { store } from './meta/store';
import { mountRouter, navigate, registerScreen } from './ui/router';
import { createBattleScreen } from './ui/screens/battle';
import { createCollectionScreen } from './ui/screens/collection';
import { createDeckScreen } from './ui/screens/deck';
import { createHomeScreen } from './ui/screens/home';
import { createIntroScreen } from './ui/screens/intro';
import { createPacksScreen } from './ui/screens/packs';
import { createResultsScreen } from './ui/screens/results';
import { createSelectScreen } from './ui/screens/select';
import { createSettingsScreen } from './ui/screens/settings';

registerScreen('intro', createIntroScreen);
registerScreen('home', createHomeScreen);
registerScreen('packs', createPacksScreen);
registerScreen('collection', createCollectionScreen);
registerScreen('deck', createDeckScreen);
registerScreen('select', createSelectScreen);
registerScreen('battle', createBattleScreen);
registerScreen('results', createResultsScreen);
registerScreen('settings', createSettingsScreen);

const root = document.getElementById('app');
if (!root) throw new Error('#app missing from index.html');

mountRouter(root);
// First launch runs the starter pack + training battle before the menu exists.
navigate(store.state.introDone ? 'home' : 'intro');
