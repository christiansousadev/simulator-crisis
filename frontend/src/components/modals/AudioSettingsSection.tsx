import { useId } from "react";
import { audioStrings } from "../../i18n/audioStrings";
import { AUDIO_BUSES, useAudioStore } from "../../store/useAudioStore";
import { useGameStore } from "../../store/useGameStore";
import { playBusPreview, playUiConfirmSound, unlockAudio } from "../../utils/sound";
import { Bank, Fader, Rocker } from "../menu/Controls";
import Key from "../menu/Key";

// SETTINGS > AUDIO: MASTER MUTE PLUS ONE FADER PER BUS (MASTER, MUSIC, AMBIENCE, INTERFACE, ALERTS,
// EFFECTS). Everything is read from and written to useAudioStore, which persists and drives the engine.
// Letting go of a fader plays a sample of that bus.
export default function AudioSettingsSection({ id }: { id?: string }) {
  const language = useGameStore((s) => s.language);
  const s = audioStrings(language);
  const volumes = useAudioStore((st) => st.volumes);
  const muted = useAudioStore((st) => st.muted);
  const setMuted = useAudioStore((st) => st.setMuted);
  const setVolume = useAudioStore((st) => st.setVolume);
  const resetVolumes = useAudioStore((st) => st.resetVolumes);
  const muteId = useId();

  const handleMute = (next: boolean) => {
    setMuted(next);
    if (!next) {
      unlockAudio();
      playUiConfirmSound();
    }
  };

  return (
    <Bank id={id} title={s.section} testId="audio-settings">
      <Rocker label={s.muteAll} checked={muted} onChange={handleMute} describedBy={`${muteId}-hint`} />
      <p id={`${muteId}-hint`} className="m-bank-note !mt-0 mb-2">{s.muteAllHint}</p>
      <div role="group" aria-label={s.section}>
        {AUDIO_BUSES.map((bus) => {
          const percent = Math.round(volumes[bus] * 100);
          return (
            <Fader key={bus} testId={`audio-bus-${bus}`} label={s.buses[bus]} hint={s.hints[bus]} value={percent} display={`${percent}%`}
              min={0} max={100} step={5} dimmed={muted} valueText={s.valueText(percent, muted)}
              onChange={(v) => setVolume(bus, v / 100)} onSettle={() => playBusPreview(bus)} />
          );
        })}
      </div>
      <Key size="sm" className="mt-2" onClick={resetVolumes}>{s.reset}</Key>
    </Bank>
  );
}
