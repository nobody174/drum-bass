import { loadProgress } from "../progress/progress";
import { songStore, type StoredSong } from "../storage/songs";
import { isLessonId, lessonSong } from "./lessons";

/** A song to play, by id: a lesson exercise is built on the spot, everything else comes from the library. */
export async function loadSong(songId: string): Promise<StoredSong | null> {
  return isLessonId(songId) ? lessonSong(songId, loadProgress()) : songStore.getSong(songId);
}
