import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { startAutosave } from './store/autosave';
import { useTreeStore } from './store/treeStore';
import './styles.css';

startAutosave({
  getTree: () => useTreeStore.getState().tree,
  subscribe: useTreeStore.subscribe,
  onOtherTab: (tree) => useTreeStore.getState().syncTree(tree),
  onWorking: (working) =>
    useTreeStore.getState().setNotice(
      working
        ? null
        : { text: "Your work isn't being kept automatically. Click Save so you don't lose it.", isProblem: true },
    ),
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
