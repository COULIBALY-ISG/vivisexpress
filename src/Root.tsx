import { Composition, registerRoot, Series } from 'remotion';
import { Scene1Intro } from './components/scenes/Scene1Intro';
import { Scene2Ordering } from './components/scenes/Scene2Ordering';
import { Scene3Preparation } from './components/scenes/Scene3Preparation';
import { Scene4Delivery } from './components/scenes/Scene4Delivery';
import { Scene5Finale } from './components/scenes/Scene5Finale';

const FPS = 30;
const WIDTH = 1080;
const HEIGHT = 1920;

export const VivisCustomerJourneyVideo = () => (
  <Series>
    <Series.Sequence durationInFrames={120}>
      <Scene1Intro />
    </Series.Sequence>
    <Series.Sequence durationInFrames={150}>
      <Scene2Ordering />
    </Series.Sequence>
    <Series.Sequence durationInFrames={150}>
      <Scene3Preparation />
    </Series.Sequence>
    <Series.Sequence durationInFrames={150}>
      <Scene4Delivery />
    </Series.Sequence>
    <Series.Sequence durationInFrames={150}>
      <Scene5Finale />
    </Series.Sequence>
  </Series>
);

const RemotionRoot = () => (
  <>
    <Composition
      id="VivisCustomerJourneyVideo"
      component={VivisCustomerJourneyVideo}
      durationInFrames={720}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
    />
  </>
);

registerRoot(RemotionRoot);
