import { ReactFlowProvider } from '@xyflow/react';
import { FamilyCanvas } from './canvas/FamilyCanvas';
import { Legend } from './canvas/Legend';
import { JoinGroupBox } from './panels/GroupBoxes';
import { GroupPanel } from './panels/GroupPanel';
import { LineChooser } from './panels/LineChooser';
import { NoticeBar } from './panels/NoticeBar';
import { PersonPanel } from './panels/PersonPanel';
import { RelationshipPicker } from './panels/RelationshipPicker';
import { StartBox } from './panels/StartBox';
import { Toolbar } from './panels/Toolbar';
import { useTreeStore } from './store/treeStore';

export default function App() {
  const treeNumber = useTreeStore((state) => state.treeNumber);
  return (
    <div className="app">
      <ReactFlowProvider key={treeNumber}>
        <Toolbar />
        <main className="workspace">
          <div className="canvas-column">
            <FamilyCanvas />
            <Legend />
          </div>
          <PersonPanel />
          <GroupPanel />
        </main>
      </ReactFlowProvider>
      <LineChooser />
      <RelationshipPicker />
      <JoinGroupBox />
      <StartBox />
      <NoticeBar />
    </div>
  );
}
