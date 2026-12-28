import type { PlaybackEngineApi } from "../../hooks/usePlaybackEngine";
import { KeyControl } from "./KeyControl";
import { MasterVolume } from "./MasterVolume";
import { SpeedControl } from "./SpeedControl";
import { Transport } from "./Transport";

/**
 * The bar along the bottom: how the song sounds (speed, key) on the left,
 * transport in the middle, output volume on the right. Tools that act on the
 * timeline rather than the sound (zoom) live with the timeline instead.
 */
export function ControlBar({ engine }: { engine: PlaybackEngineApi }) {
  return (
    <div className="control-bar">
      <div className="control-bar-zone">
        <SpeedControl rate={engine.playbackRate} onChange={engine.setPlaybackRate} />
        <KeyControl
          keys={engine.keys}
          semitones={engine.transpose}
          subscribeTime={engine.subscribeTime}
          onChange={engine.setTranspose}
        />
      </div>
      <Transport
        isPlaying={engine.isPlaying}
        duration={engine.duration}
        loopEnabled={engine.loopEnabled}
        hasLoop={!!engine.loopRegion}
        subscribeTime={engine.subscribeTime}
        onTogglePlay={engine.togglePlay}
        onStop={engine.stop}
        onToggleLoop={engine.toggleLoopEnabled}
      />
      <div className="control-bar-zone control-bar-right">
        <MasterVolume volume={engine.masterVolume} onChange={engine.setMasterVolume} />
      </div>
    </div>
  );
}
