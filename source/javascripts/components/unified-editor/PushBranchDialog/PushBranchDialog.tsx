import {
  BitkitAlert,
  BitkitButton,
  BitkitFormDialog,
  BitkitRadio,
  BitkitRadioGroup,
  BitkitTextArea,
  BitkitTextInput,
} from '@bitrise/bitkit-v2';
import { useEffect, useMemo, useRef } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import useBitriseYmlStore from '@/hooks/useBitriseYmlStore';
import { PushBranchPayload, PushError } from '@/hooks/usePushBranch';

import ChangedModulesNote from '../ChangedModulesNote/ChangedModulesNote';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onCloseComplete?: () => void;
  isPushPending?: boolean;
  pushError?: PushError;
  onPush: (values: PushBranchPayload) => void;
  onManualUpdate: () => void;
};

const GIT_BRANCH_INVALID_CHARS = /[ ~^:?*[\]\\]|[\u007f]/u;
const GIT_BRANCH_INVALID_SEQUENCES = /\.\.|@\{|\/\//;
const GIT_BRANCH_INVALID_START = /^[./]/;
const GIT_BRANCH_INVALID_END = /[./]$|\.lock$/;

function validateBranchName(branch: string): string | true {
  if (
    GIT_BRANCH_INVALID_CHARS.test(branch) ||
    GIT_BRANCH_INVALID_SEQUENCES.test(branch) ||
    GIT_BRANCH_INVALID_START.test(branch) ||
    GIT_BRANCH_INVALID_END.test(branch)
  ) {
    return 'Invalid branch name. Must follow Git branch naming rules.';
  }
  return true;
}

const PushBranchDialog = ({
  isOpen,
  onClose,
  onCloseComplete,
  isPushPending,
  pushError,
  onPush,
  onManualUpdate,
}: Props) => {
  const configBranch = useBitriseYmlStore((s) => s.configBranch);

  const defaultValues: PushBranchPayload = useMemo(
    () => ({
      branch: configBranch ?? '',
      message: 'Update Bitrise configuration via Workflow Editor',
    }),
    [configBranch],
  );

  const { control, formState, getValues, handleSubmit, reset } = useForm<PushBranchPayload>({
    defaultValues,
    mode: 'onChange',
  });
  const branchInputRef = useRef<HTMLInputElement>(null);

  const branchValue = useWatch({ control, name: 'branch' });
  const isCurrentBranch = branchValue === (configBranch ?? '');

  const selectTarget = (target: 'current' | 'new') => {
    const newBranch = target === 'current' ? (configBranch ?? '') : '';
    reset({ branch: newBranch, message: getValues('message') }, { keepErrors: false });
  };

  const visiblePushError =
    pushError?.protectedBranch === undefined || pushError.protectedBranch === branchValue ? pushError : undefined;

  useEffect(() => {
    if (isOpen) {
      reset(defaultValues);
    }
  }, [isOpen, reset, defaultValues]);

  return (
    <BitkitFormDialog
      title="Push changes"
      open={isOpen}
      onOpenChange={({ open }) => {
        if (!open) onClose();
      }}
      onExitComplete={onCloseComplete}
      onSubmit={handleSubmit(onPush)}
      state={isPushPending ? 'loading' : undefined}
      footerButtons={
        <>
          <BitkitButton
            variant="tertiary"
            onClick={() => {
              onClose();
              onManualUpdate();
            }}
            marginInlineEnd="auto"
            state={isPushPending ? 'disabled' : undefined}
          >
            Manual update
          </BitkitButton>
          <BitkitButton variant="secondary" onClick={onClose} state={isPushPending ? 'disabled' : undefined}>
            Cancel
          </BitkitButton>
          <BitkitButton type="submit" state={isPushPending ? 'loading' : !formState.isValid ? 'disabled' : undefined}>
            Push changes
          </BitkitButton>
        </>
      }
    >
      <ChangedModulesNote />
      <BitkitRadioGroup
        groupLabel="Target"
        layout="horizontal"
        value={isCurrentBranch ? 'current' : 'new'}
        onValueChange={({ value }) => selectTarget(value === 'current' ? 'current' : 'new')}
      >
        <BitkitRadio value="current" labelText="Current branch" />
        <BitkitRadio value="new" labelText="New branch" />
      </BitkitRadioGroup>
      <Controller
        control={control}
        name="branch"
        rules={{
          required: 'Branch name is required',
          validate: !isCurrentBranch ? validateBranchName : undefined,
        }}
        render={({ field, fieldState }) => (
          <BitkitTextInput
            label="Branch name"
            placeholder="new-branch-name"
            helperText="Must follow Git branch naming rules."
            state={isCurrentBranch ? 'readOnly' : undefined}
            errorText={fieldState.error?.message}
            inputProps={field}
            inputRef={branchInputRef}
          />
        )}
      />
      <Controller
        control={control}
        name="message"
        rules={{ required: 'Commit message is required' }}
        render={({ field }) => (
          <BitkitTextArea
            label="Commit message"
            placeholder="e.g. Update Bitrise configuration via Workflow Editor"
            helperText="Appears in your Git commit history."
            textareaProps={field}
          />
        )}
      />
      {visiblePushError && (
        <BitkitAlert
          variant="critical"
          messageText={visiblePushError.message}
          action={
            visiblePushError.protectedBranch && isCurrentBranch
              ? {
                  label: 'Push to a new branch',
                  onClick: () => {
                    selectTarget('new');
                    branchInputRef.current?.focus();
                  },
                }
              : undefined
          }
        />
      )}
    </BitkitFormDialog>
  );
};

export default PushBranchDialog;
