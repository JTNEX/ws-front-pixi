/** カード 1 枚。instanceId は同じ cardNo の複数枚を区別するための盤面上の識別子。 */
export interface Card {
  readonly instanceId: string;
  readonly cardNo: string;
  readonly name: string;
  readonly cardType: string;
  readonly level: number;
  readonly cost: number;
  readonly power: number;
  readonly soul: number;
  readonly color: string;
  readonly trigger: string;
  readonly features: readonly string[];
  readonly title: string;
  readonly flavor: string;
  readonly text: string;
  readonly imageURL: string;
}

export function isCard(value: unknown): value is Card {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.instanceId === 'string' &&
    typeof v.cardNo === 'string' &&
    typeof v.name === 'string' &&
    typeof v.imageURL === 'string' &&
    Array.isArray(v.features)
  );
}
