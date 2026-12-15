import { type editor } from 'monaco-editor';

// Bitkit Dark Monaco theme, built from Bitkit colour tokens (the comment names each token).
// Registered in MonacoUtils, next to loader.config, so it exists before any editor mounts.
export const BITRISE_DARK_THEME_ID = 'bitrise-dark';

export const BITRISE_DARK_THEME: editor.IStandaloneThemeData = {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: '', foreground: 'e4e1e9', background: '1a1b2e' }, // neutral-dark.20
    { token: 'type.yaml', foreground: 'c289e6' }, // purple.70
    { token: 'string', foreground: '77cf8f' }, // green.70
    { token: 'string.yaml', foreground: '77cf8f' }, // green.70
    { token: 'string.shell', foreground: '77cf8f' }, // green.70
    { token: 'string.escape', foreground: 'fd9730' }, // orange.70
    { token: 'number', foreground: 'ffb766' }, // orange.80
    { token: 'number.float', foreground: 'ffb766' }, // orange.80
    { token: 'number.hex', foreground: 'ffb766' }, // orange.80
    { token: 'number.octal', foreground: 'ffb766' }, // orange.80
    { token: 'number.date', foreground: 'ffb766' }, // orange.80
    { token: 'number.infinity', foreground: 'ffb766' }, // orange.80
    { token: 'number.nan', foreground: 'ffb766' }, // orange.80
    { token: 'keyword.yaml', foreground: '9ca1f8' }, // indigo.70
    { token: 'comment', foreground: 'a097ae', fontStyle: 'italic' }, // neutral-dark.50
    { token: 'operators', foreground: 'bab3c5' }, // neutral-dark.40
    { token: 'meta.directive', foreground: 'bab3c5' }, // neutral-dark.40
    { token: 'delimiter', foreground: 'bab3c5' }, // neutral-dark.40
    { token: 'namespace', foreground: 'f9cc15' }, // yellow.80
    { token: 'tag', foreground: 'ff8091' }, // red.70
    { token: 'invalid', foreground: 'f7596c' }, // red.60
    { token: 'string.invalid', foreground: 'f7596c' }, // red.60
    { token: 'string.escape.invalid', foreground: 'f7596c' }, // red.60
    { token: 'keyword.shell', foreground: 'c289e6' }, // purple.70
    { token: 'keyword', foreground: 'c289e6' }, // purple.70
    { token: 'type.identifier', foreground: '71b8ef' }, // blue.70
    { token: 'variable', foreground: '55cec3' }, // turquoise.70
    { token: 'variable.predefined', foreground: '8ae0d7' }, // turquoise.80
    { token: 'attribute.name', foreground: 'b7bffc' }, // indigo.80
    { token: 'metatag', foreground: 'a097ae' }, // neutral-dark.50
    { token: 'constants', foreground: 'ffb766' }, // orange.80
    { token: 'string.heredoc.delimiter', foreground: 'ffb766' }, // orange.80
  ],
  colors: {
    'editor.foreground': '#e4e1e9', // neutral-dark.20
    'editorBracketHighlight.foreground1': '#d5adeb', // purple.80
    'editorBracketHighlight.foreground2': '#71b8ef', // blue.70
    'editorBracketHighlight.foreground3': '#f9cc15', // yellow.80
    'editorBracketHighlight.unexpectedBracket.foreground': '#f7596c', // red.60
    'editorBracketMatch.background': '#7b3ba54d', // purple.40/30
    'editorBracketMatch.border': '#ae63de', // purple.60
    'editor.background': '#1a1b2e', // neutral-dark.95
    'editorGutter.background': '#1a1b2e', // neutral-dark.95
    'minimap.background': '#1a1b2e', // neutral-dark.95
    'editorStickyScroll.background': '#1a1b2e', // neutral-dark.95
    'editorLineNumber.foreground': '#867d98', // neutral-dark.60
    'editorLineNumber.activeForeground': '#e4e1e9', // neutral-dark.20
    'editorCursor.foreground': '#c289e6', // purple.70
    'editor.lineHighlightBackground': '#25243b', // neutral-dark.93
    'editor.lineHighlightBorder': '#25243b', // neutral-dark.93
    'editorIndentGuide.background1': '#32304a', // neutral-dark.90
    'editorIndentGuide.background': '#32304a', // neutral-dark.90
    'editorIndentGuide.activeBackground1': '#6c6482', // neutral-dark.70
    'editorIndentGuide.activeBackground': '#6c6482', // neutral-dark.70
    'editorWhitespace.foreground': '#4d4864', // neutral-dark.80
    'editorGutter.foldingControlForeground': '#a097ae', // neutral-dark.50
    'editorStickyScrollHover.background': '#25243b', // neutral-dark.93
    'editorStickyScroll.shadow': '#00000080',
    'scrollbar.shadow': '#00000080',
    'scrollbarSlider.background': '#6c648266', // neutral-dark.70/40
    'scrollbarSlider.hoverBackground': '#6c648299', // neutral-dark.70/60
    'scrollbarSlider.activeBackground': '#867d98b3', // neutral-dark.60/70
    'editorOverviewRuler.border': '#32304a', // neutral-dark.90
    'editor.selectionBackground': '#7b3ba58c', // purple.40/55
    'editor.inactiveSelectionBackground': '#4d4864b3', // neutral-dark.80/70
    'editor.selectionHighlightBackground': '#ae63de38', // purple.60/22
    'editor.wordHighlightBackground': '#6c648259', // neutral-dark.70/35
    'editor.wordHighlightStrongBackground': '#6c648259', // neutral-dark.70/35
    'editor.wordHighlightTextBackground': '#6c648259', // neutral-dark.70/35
    'editor.findMatchBackground': '#875b00cc', // yellow.40/80
    'editor.findMatchHighlightBackground': '#b27e004d', // yellow.50/30
    'editor.findRangeHighlightBackground': '#4d486466', // neutral-dark.80/40
    'editorError.foreground': '#f7596c', // red.60
    'editorOverviewRuler.errorForeground': '#f7596c', // red.60
    'editorWarning.foreground': '#ebba00', // yellow.70
    'editorOverviewRuler.warningForeground': '#ebba00', // yellow.70
    'editorInfo.foreground': '#71b8ef', // blue.70
    'editorOverviewRuler.infoForeground': '#71b8ef', // blue.70
    'editorWidget.background': '#25243b', // neutral-dark.93
    'editorSuggestWidget.background': '#25243b', // neutral-dark.93
    'editorHoverWidget.background': '#25243b', // neutral-dark.93
    'editorHoverWidget.statusBarBackground': '#25243b', // neutral-dark.93
    'editorWidget.border': '#4d4864', // neutral-dark.80
    'editorSuggestWidget.border': '#4d4864', // neutral-dark.80
    'editorHoverWidget.border': '#4d4864', // neutral-dark.80
    'editorWidget.foreground': '#e4e1e9', // neutral-dark.20
    'editorSuggestWidget.foreground': '#e4e1e9', // neutral-dark.20
    'editorHoverWidget.foreground': '#e4e1e9', // neutral-dark.20
    'editorSuggestWidget.selectedBackground': '#421560', // purple.20
    'list.activeSelectionBackground': '#421560', // purple.20
    'list.focusBackground': '#421560', // purple.20
    'quickInputList.focusBackground': '#421560', // purple.20
    'editorSuggestWidget.selectedForeground': '#f2f0f5', // neutral-dark.10
    'list.activeSelectionForeground': '#f2f0f5', // neutral-dark.10
    'quickInputList.focusForeground': '#f2f0f5', // neutral-dark.10
    'editorSuggestWidget.highlightForeground': '#c289e6', // purple.70
    'editorSuggestWidget.focusHighlightForeground': '#c289e6', // purple.70
    'list.highlightForeground': '#c289e6', // purple.70
    'list.hoverBackground': '#32304a', // neutral-dark.90
    'input.background': '#1a1b2e', // neutral-dark.95
    'input.border': '#4d4864', // neutral-dark.80
    focusBorder: '#9247c2', // purple.50
    'widget.shadow': '#00000099',
    'diffEditor.insertedTextBackground': '#2a9d4c4d', // green.50/30
    'diffEditor.insertedLineBackground': '#1672312e', // green.40/18
    'diffEditorGutter.insertedLineBackground': '#1672312e', // green.40/18
    'diffEditorOverview.insertedForeground': '#1672312e', // green.40/18
    'diffEditor.removedTextBackground': '#d72d404d', // red.50/30
    'diffEditor.removedLineBackground': '#a91e2e2e', // red.40/18
    'diffEditorGutter.removedLineBackground': '#a91e2e2e', // red.40/18
    'diffEditorOverview.removedForeground': '#a91e2e2e', // red.40/18
    'diffEditor.diagonalFill': '#4d486480', // neutral-dark.80/50
    'diffEditor.unchangedRegionBackground': '#25243b', // neutral-dark.93
    'diffEditor.unchangedCodeBackground': '#25243b', // neutral-dark.93
    'diffEditor.border': '#32304a', // neutral-dark.90
  },
};
