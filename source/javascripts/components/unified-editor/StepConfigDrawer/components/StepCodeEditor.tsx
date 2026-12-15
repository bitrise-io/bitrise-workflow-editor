import { BitkitLabel } from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { Editor } from '@monaco-editor/react';
import type { editor } from 'monaco-editor';
import { useCallback, useEffect, useState } from 'react';

import { BITRISE_DARK_THEME_ID } from '@/core/utils/MonacoTheme';
import MonacoUtils from '@/core/utils/MonacoUtils';
import { useIsReadOnlyView } from '@/hooks/useTree';

const EDITOR_OPTIONS = {
  fontSize: 13,
  fontFamily: 'mono',
  roundedSelection: false,
  scrollBeyondLastLine: false,
  stickyScroll: { enabled: true },
  contextmenu: false,
  minimap: { enabled: false },
  padding: { top: 16, bottom: 16 },
};

type Props = {
  label?: string;
  value: string;
  defaultValue?: string;
  onChange: (value: string | null) => void;
};

const StepCodeEditor = ({ label, value, defaultValue, onChange }: Props) => {
  const isReadOnlyView = useIsReadOnlyView();
  const [editorInstance, setEditor] = useState<editor.IStandaloneCodeEditor>();

  const updateEditorHeight = useCallback(() => {
    if (!editorInstance) {
      return;
    }

    const contentHeight = Math.min(editorInstance?.getContentHeight() || 250, window.innerHeight * 0.5);
    requestAnimationFrame(() =>
      editorInstance?.layout({
        height: contentHeight,
        width: editorInstance?.getLayoutInfo().width,
      }),
    );
  }, [editorInstance]);

  useEffect(() => {
    editorInstance?.onDidContentSizeChange(updateEditorHeight);
    updateEditorHeight();
    return undefined;
  }, [editorInstance, updateEditorHeight]);

  return (
    <Box display="flex" flexDirection="column" gap="8">
      {label && <BitkitLabel>{label}</BitkitLabel>}
      <Editor
        theme={BITRISE_DARK_THEME_ID}
        onMount={setEditor}
        defaultLanguage="shell"
        options={{ ...EDITOR_OPTIONS, ariaLabel: label, readOnly: isReadOnlyView }}
        value={value || defaultValue}
        onChange={(changedValue) => onChange(changedValue || null)}
        beforeMount={MonacoUtils.configureEnvVarsCompletionProvider}
      />
    </Box>
  );
};

export default StepCodeEditor;
