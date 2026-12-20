import { Compiler } from 'inkjs/full';
import type { Plugin } from 'vite';

/**
 * Lets the game `import story from './x.ink'`. The Ink source is compiled to Ink's JSON format at
 * build time, so writing dialogue is: edit the .ink file (in Inky or any editor) and save.
 * Compile errors fail the build with the Ink line number.
 */
export function inkPlugin(): Plugin {
  return {
    name: 'ink',
    transform(src, id) {
      if (!id.endsWith('.ink')) return null;
      const compiler = new Compiler(src);
      let story;
      try {
        story = compiler.Compile();
      } catch {
        this.error(`Ink errors in ${id}:\n${compiler.errors.join('\n')}`);
      }
      return { code: `export default ${JSON.stringify(story.ToJson())};`, map: null };
    },
  };
}
