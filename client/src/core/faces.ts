// The character's face for each emotion. Muse writes these sixteen files when it
// makes the character (see SKILL.md); every emotion needs its file, because the
// bundler resolves the imports when it builds.
import type { Emotion } from "../../../server/src/talk";
import angry from "../character/faces/angry.webp";
import bliss from "../character/faces/bliss.webp";
import fingerLips from "../character/faces/finger_lips.webp";
import flushed from "../character/faces/flushed.webp";
import kiss from "../character/faces/kiss.webp";
import happy from "../character/faces/happy.webp";
import laugh from "../character/faces/laugh.webp";
import neutral from "../character/faces/neutral.webp";
import sad from "../character/faces/sad.webp";
import seductive from "../character/faces/seductive.webp";
import shy from "../character/faces/shy.webp";
import sleepy from "../character/faces/sleepy.webp";
import surprised from "../character/faces/surprised.webp";
import teasing from "../character/faces/teasing.webp";
import thinking from "../character/faces/thinking.webp";
import troubled from "../character/faces/troubled.webp";

export const FACES: Record<Emotion, string> = {
  neutral,
  happy,
  laugh,
  shy,
  surprised,
  sad,
  angry,
  thinking,
  troubled,
  sleepy,
  seductive,
  teasing,
  flushed,
  kiss,
  bliss,
  finger_lips: fingerLips,
};

export function faceOf(emotion: string): string {
  return FACES[emotion as Emotion] ?? neutral;
}
