/** A set of recorded notes, loaded once per app run and pitched to fill the gaps between them. */
export class SampleSet {
  private buffers = new Map<number, AudioBuffer>();
  private loading: Promise<void> | null = null;

  /** `notes` pairs a file name in public/samples/<folder>/ with its MIDI note. */
  constructor(private folder: string, private notes: readonly (readonly [string, number])[]) {}

  load(ctx: BaseAudioContext) {
    this.loading ??= Promise.all(this.notes.map(async ([name, midi]) => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}samples/${this.folder}/${name}.mp3`);
        this.buffers.set(midi, await ctx.decodeAudioData(await res.arrayBuffer()));
      } catch {
        // A missing sample only means its neighbour gets pitched further.
      }
    })).then(() => undefined);
    return this.loading;
  }

  /** The closest recorded note and the playback rate that turns it into `midi`, or null while loading. */
  find(midi: number) {
    let best: number | null = null;
    for (const m of this.buffers.keys()) {
      if (best === null || Math.abs(m - midi) < Math.abs(best - midi)) best = m;
    }
    if (best === null) return null;
    return { buffer: this.buffers.get(best)!, rate: 2 ** ((midi - best) / 12) };
  }
}
