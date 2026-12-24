import './style.css';
import { loadLanguage } from './i18n';

// The game's texts are read as its modules load, so the language has to be there first.
void loadLanguage().then(() => import('./main'));
