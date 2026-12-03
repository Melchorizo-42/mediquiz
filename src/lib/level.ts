export interface LevelInfo {
  number: number;
  name: string;
  xp: number;
  currentFloor: number;
  nextXp: number;
  progress: number;
}

const LEVEL_NAMES = ["Curioso", "Aprendiz", "Constante", "Experto", "Maestro", "Leyenda", "Guía"];

export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export function levelInfo(xp: number): LevelInfo {
  let number = 1;
  while (number < 99 && xp >= xpForLevel(number + 1)) number++;
  const currentFloor = xpForLevel(number);
  const nextXp = xpForLevel(number + 1);
  const progress = nextXp > currentFloor ? Math.min(1, Math.max(0, (xp - currentFloor) / (nextXp - currentFloor))) : 1;
  return {
    number,
    name: LEVEL_NAMES[Math.min(LEVEL_NAMES.length - 1, number - 1)],
    xp,
    currentFloor,
    nextXp,
    progress,
  };
}
