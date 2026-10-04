// CRITICAL: BackgroundTasks MUST be imported before any component is rendered.
// expo-task-manager requires task definitions at module scope.
import './src/services/BackgroundTasks';

import { registerRootComponent } from 'expo';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App)
registerRootComponent(App);
