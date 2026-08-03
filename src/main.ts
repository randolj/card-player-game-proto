import './styles.css';

import { mountRouter, navigate, registerScreen } from './ui/router';
import { createBattleScreen } from './ui/screens/battle';
import { createCollectionScreen } from './ui/screens/collection';
import { createDeckScreen } from './ui/screens/deck';
import { createHomeScreen } from './ui/screens/home';
import { createPacksScreen } from './ui/screens/packs';
import { createResultsScreen } from './ui/screens/results';
import { createSelectScreen } from './ui/screens/select';
import { createSettingsScreen } from './ui/screens/settings';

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
navigate('home');
