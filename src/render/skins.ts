/**
 * Zone variants of the commonest foes: the same rig and silhouette in each later zone's own colours
 * (models/<kind>@<zone>.glb). They load when a zone starts; until one has, the foe wears its base model.
 */
export const VARIANT_KINDS = ['skitter', 'warden', 'kite'] as const;
export const VARIANT_ZONES = ['transit', 'servers', 'hydro', 'labs', 'core'] as const;

/** The variant model keys a zone uses, e.g. 'skitter@transit'; none for the market (it has the base models). */
export function variantKeys(zone: string | undefined): string[] {
  return (VARIANT_ZONES as readonly string[]).includes(zone ?? '') ? VARIANT_KINDS.map((k) => `${k}@${zone}`) : [];
}

/** The base kind a model key belongs to: its GLB root and part names use this ('warden@labs' -> 'warden'). */
export function modelKind(key: string): string {
  return key.split('@')[0];
}

/** Which model a foe of `kind` wears in `zone`: its zone variant once loaded, otherwise the base model. */
export function skinKey(kind: string, zone: string | undefined, has: (key: string) => boolean): string {
  const v = `${kind}@${zone}`;
  return zone && has(v) ? v : kind;
}
