import { catalog, presets, type Selection, type ModuleSpec } from './catalog';
export function resolveSelection(
  input: Selection,
  graph: Readonly<Record<string, ModuleSpec>> = catalog,
): string[] {
  if (!Object.hasOwn(presets, input.preset)) throw Error('Unknown preset ' + input.preset);
  const removed = new Set(input.remove);
  for (const id of [...input.add, ...removed]) {
    if (!Object.hasOwn(graph, id)) throw Error('Unknown option ' + id);
    if (removed.has(id) && input.add.includes(id)) throw Error('Conflicting options: ' + id);
  }
  const active = new Set<string>();
  function visit(id: string, path: string[]) {
    const chain = [...path, id];
    if (!Object.hasOwn(graph, id) || removed.has(id) || path.includes(id))
      throw Error('Invalid dependency: ' + chain.join(' -> '));
    if (active.has(id)) return;
    for (const dep of graph[id]!.requires) visit(dep, chain);
    active.add(id);
  }
  visit('base', []);
  for (const id of [...presets[input.preset].filter((key) => !removed.has(key)), ...input.add])
    visit(id, []);
  return [...active].sort();
}
export function packagesFor(ids: string[], field: 'dependencies' | 'plugins' = 'dependencies') {
  return [...new Set(ids.flatMap((id) => catalog[id as keyof typeof catalog][field]))].sort();
}
