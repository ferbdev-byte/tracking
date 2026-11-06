// First, before any screen module creates its styles: text styles map onto the app font (theme/fonts.ts).
import './src/theme/installFont';
import './src/services/BackgroundTasks';
import { registerRootComponent } from 'expo';
import App from './App';

registerRootComponent(App);
