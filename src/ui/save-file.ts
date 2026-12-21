/**
 * The browser side of save files: hand a text file to the person (download, or the iPad's share
 * sheet with "Save to Files"), and ask for one back with the file picker. The rules for what goes
 * in the file are in services/save.ts.
 *
 * Both run straight from a button press: browsers only open a file picker or share sheet during a
 * tap or key press, and Phaser handles its input inside the browser's own event, so that holds.
 * Nothing leaves the device: the file is made in memory and given to the person.
 */

/** Give the person a text file. */
export function downloadText(name: string, text: string): void {
  const file = new File([text], name, { type: 'application/json' });
  // iPad (and phones): the share sheet offers "Save to Files"; a plain download is clumsy there
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (navigator.maxTouchPoints > 0 && nav.canShare?.({ files: [file] })) {
    navigator.share({ files: [file], title: name }).catch(() => undefined); // closing the sheet is fine
    return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Ask for a file and read it as text. `got` doesn't run if the person cancels. */
export function pickTextFile(got: (text: string) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json,text/plain';
  input.style.display = 'none';
  document.body.appendChild(input);
  input.addEventListener('cancel', () => input.remove());
  input.addEventListener('change', () => {
    const f = input.files?.[0];
    input.remove();
    if (f) f.text().then(got, () => got(''));
  });
  input.click();
}
