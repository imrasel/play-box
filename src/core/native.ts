/** The Android app's bridge (android/…/Bridge.java). Missing on the web, where every caller falls back. */
type Bridge = {
  keepAwake(on: boolean): void;
  saveFile(name: string, mime: string, base64: string): boolean;
};

export const native = (window as unknown as { PlayBoxAndroid?: Bridge }).PlayBoxAndroid;

/** Saves bytes to the phone's Downloads through the app. */
export async function saveNative(name: string, blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return native!.saveFile(name, blob.type, btoa(text));
}
