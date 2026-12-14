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
  const str = (k: keyof Card) => typeof v[k] === 'string';
  const num = (k: keyof Card) => typeof v[k] === 'number' && Number.isFinite(v[k]);
  return (
    STRING_FIELDS.every(str) &&
    NUMBER_FIELDS.every(num) &&
    Array.isArray(v.features) &&
    v.features.every((f) => typeof f === 'string')
  );
}

const STRING_FIELDS = ['instanceId', 'cardNo', 'name', 'cardType', 'color', 'trigger', 'title', 'flavor', 'text', 'imageURL'] as const;
const NUMBER_FIELDS = ['level', 'cost', 'power', 'soul'] as const;

/** クライマックスの判定規約（ダメージのキャンセル判定に使う） */
export const CLIMAX_TYPE = 'Climax';
export const isClimax = (card: Card): boolean => card.cardType === CLIMAX_TYPE;
