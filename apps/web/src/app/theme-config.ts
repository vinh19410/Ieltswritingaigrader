/**
 * Whether learners can choose light, dark or system. While this is false the
 * app is forced to light, whatever the device or a saved choice says. When
 * turning it off, also remove the theme script from index.html.
 */
export const THEME_TOGGLE_ENABLED: boolean = true;

/** localStorage key holding the learner's choice. */
export const THEME_STORAGE_KEY = "theme";
