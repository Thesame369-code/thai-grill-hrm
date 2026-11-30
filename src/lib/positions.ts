/** Thứ tự vị trí trong quán: Bếp → Pha chế → Phục vụ → Thu ngân → Quản lý → khác. */
const ORDER: [RegExp, number][] = [[/bếp|bep/i, 0], [/pha chế|pha che|bar/i, 1], [/phục vụ|phuc vu/i, 2], [/thu ngân|thu ngan/i, 3], [/quản lý|quan ly/i, 4]];

export function positionRank(name?: string | null): number {
  if (!name) return 9;
  return ORDER.find(([re]) => re.test(name))?.[1] ?? 5;
}

export function byPosition<T>(get: (x: T) => string | null | undefined) {
  return (a: T, b: T) => positionRank(get(a)) - positionRank(get(b)) || (get(a) ?? "").localeCompare(get(b) ?? "", "vi");
}
