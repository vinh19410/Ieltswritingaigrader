export interface CriterionBands {
  taskResponse: number;
  coherenceCohesion: number;
  lexicalResource: number;
  grammaticalRange: number;
}

export function calculateOverallBand(bands: CriterionBands): number {
  const average = (
    bands.taskResponse +
    bands.coherenceCohesion +
    bands.lexicalResource +
    bands.grammaticalRange
  ) / 4;

  return Math.round(average * 2) / 2;
}
