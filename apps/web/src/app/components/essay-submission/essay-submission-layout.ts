export type EssaySubmissionLayout = {
  showGuide: boolean;
  showCollocations: boolean;
  guideDefaultSize: number;
  editorDefaultSize: number;
  collocationDefaultSize: number;
};

const LG_MIN_WIDTH = 1024;
const GUIDE_DEFAULT_SIZE = 22;
const COLLOCATION_DEFAULT_SIZE = 22;
const THREE_COLUMN_EDITOR_SIZE = 56;
const GUIDE_ONLY_EDITOR_SIZE = 78;
const EDITOR_ONLY_SIZE = 100;

export function getEssaySubmissionLayout({
  width,
  isCustomQuestion,
}: {
  width: number;
  isCustomQuestion: boolean;
}): EssaySubmissionLayout {
  const showGuide = width >= LG_MIN_WIDTH;
  const showCollocations = showGuide && !isCustomQuestion;

  if (showGuide && showCollocations) {
    return {
      showGuide,
      showCollocations,
      guideDefaultSize: GUIDE_DEFAULT_SIZE,
      editorDefaultSize: THREE_COLUMN_EDITOR_SIZE,
      collocationDefaultSize: COLLOCATION_DEFAULT_SIZE,
    };
  }

  if (showGuide) {
    return {
      showGuide,
      showCollocations,
      guideDefaultSize: GUIDE_DEFAULT_SIZE,
      editorDefaultSize: GUIDE_ONLY_EDITOR_SIZE,
      collocationDefaultSize: 0,
    };
  }

  return {
    showGuide,
    showCollocations,
    guideDefaultSize: 0,
    editorDefaultSize: EDITOR_ONLY_SIZE,
    collocationDefaultSize: 0,
  };
}
