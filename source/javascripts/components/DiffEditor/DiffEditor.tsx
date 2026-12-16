// Registers the theme (and the bundled Monaco) for this editor's own Storybook story too.
import '@/core/utils/MonacoUtils';

import { MONACO_DARK_THEME_ID } from '@bitrise/bitkit-v2';
import { DiffEditor, DiffEditorProps, MonacoDiffEditor } from '@monaco-editor/react';

import ProgressBitbot from '@/components/ProgressBitbot';

export type Props = {
  originalText: string;
  modifiedText: string;
  onChange?: (changedText: string) => void;
  onMount?: (editor: MonacoDiffEditor) => void;
  language?: string;
  readOnly?: boolean;
};

const diffEditorOptions: DiffEditorProps['options'] = {
  diffWordWrap: 'off',
  automaticLayout: true,
  roundedSelection: false,
  renderWhitespace: 'all',
  ignoreTrimWhitespace: false,
};

const DiffEditorComponent = ({ originalText, modifiedText, language = 'yaml', onChange, onMount, readOnly }: Props) => {
  const handleEditorDidMount = (editor: MonacoDiffEditor) => {
    const modifiedEditor = editor.getModifiedEditor();

    modifiedEditor.onDidChangeModelContent(() => {
      const changedText = modifiedEditor.getValue();
      onChange?.(changedText);
    });

    onMount?.(editor);
  };

  return (
    <>
      <style>
        {/* This is required because for some reason the diffOverview doesn't use the theme background color and remain white otherwise */}
        {`.monaco-diff-editor .diffOverview {
          background-color: var(--vscode-editor-background);
        }
        .monaco-diff-editor .gutterItem {
          opacity: 1 !important;
        }
      `}
      </style>
      <DiffEditor
        theme={MONACO_DARK_THEME_ID}
        language={language}
        original={originalText}
        modified={modifiedText}
        options={readOnly ? { ...diffEditorOptions, readOnly: true } : diffEditorOptions}
        loading={<ProgressBitbot />}
        onMount={handleEditorDidMount}
        keepCurrentModifiedModel
        keepCurrentOriginalModel
        wrapperProps={{ style: { flex: 1, display: 'flex' } }}
      />
    </>
  );
};

export default DiffEditorComponent;
