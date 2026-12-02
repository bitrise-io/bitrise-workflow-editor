import {
  BitkitBadge,
  BitkitButton,
  BitkitCheckbox,
  BitkitControlButton,
  BitkitDialog,
  BitkitIconButton,
  BitkitTextArea,
  BitkitTextInput,
  BitkitToggletip,
  IconDollar,
  IconEye,
  IconEyeSlash,
  IconLock,
  IconMinusCircle,
  IconPencil,
} from '@bitrise/bitkit-v2';
import { Box, BoxProps } from '@chakra-ui/react/box';
import { Skeleton } from '@chakra-ui/react/skeleton';
import { Text } from '@chakra-ui/react/text';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { Secret } from '@/core/models/Secret';
import useFeatureFlag from '@/hooks/useFeatureFlag';
import { useSecretValue, useUpsertSecret } from '@/hooks/useSecrets';
import ignore1Password, { ignore1PasswordProps } from '@/utils/ignore1Password';

import SecretErrorAlert from './SecretErrorAlert';

// The Secrets tables share the Env Vars table's shape: key, "=", value, then the row's actions. A table where
// no row has actions (e.g. only a new Secret being added) drops that column, so key and value fill the width.
export const secretRowGrid = (hasActionsColumn: boolean): BoxProps => ({
  display: 'grid',
  gridTemplateColumns: hasActionsColumn
    ? 'minmax(0, 1fr) auto minmax(0, 1fr) 88px'
    : 'minmax(0, 1fr) auto minmax(0, 1fr)',
  columnGap: '8',
  paddingInlineStart: '32',
  paddingInlineEnd: '16',
});

// Whether a Secret's row shows any action: the Shared badge, Edit / Remove, or Remove while editing a saved one.
export const hasRowActions = (secret: Secret) => Boolean(secret.isShared || !secret.isEditing || secret.isSaved);

interface SecretCardProps {
  appSlug: string;
  secret: Secret;
  onEdit: (id: string) => void;
  onCancel: () => void;
  onDelete: (id: string) => void;
  onSave: (secret: Secret) => void;
  isKeyUsed: (key: string) => boolean;
  secretSettingsUrl?: string;
  hasActionsColumn: boolean;
}

// One Secret as a row of the Secrets table, like an Env Var row. It edits in place: the value grows, and the
// options and Save / Cancel open under it.
const SecretCard = (props: SecretCardProps) => {
  const { onEdit, onCancel, onSave, onDelete, secret, appSlug, isKeyUsed, secretSettingsUrl, hasActionsColumn } = props;

  const [isShown, setIsShown] = useState(false);
  const [confirmCallback, setConfirmCallback] = useState<() => void | undefined>();
  const isPeekEnabled = useFeatureFlag('protected-secret-peek');
  const isProtectionEnforced = useFeatureFlag('enforce-protected-secrets');
  // Unsaved protected secrets have nothing stored to peek at yet.
  const canPeek = isPeekEnabled && secret.isProtected && !!secret.isSaved;

  const { data: fetchedSecretValue, isFetching: isSecretValueLoading } = useSecretValue({
    appSlug,
    secretKey: secret.key,
    isProtected: secret.isProtected,
    options: { enabled: isShown && (secret.isProtected ? canPeek && !secret.isEditing : true) },
  });

  const {
    mutate: saveSecret,
    error: saveError,
    isPending: saveLoading,
    reset: resetSave,
  } = useUpsertSecret({
    appSlug,
    options: {
      onSuccess(newSecret) {
        resetSave();
        if (newSecret) {
          onSave(newSecret);
        }
      },
    },
  });

  const secretValue = useMemo(() => {
    if (!secret.isEditing && !isShown) {
      return '••••••••';
    }

    if (secret.isProtected) {
      return secret.isEditing ? '' : fetchedSecretValue || '';
    }

    return fetchedSecretValue || secret.value;
  }, [fetchedSecretValue, isShown, secret.isEditing, secret.isProtected, secret.value]);

  const {
    control,
    register,
    watch,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<Secret>({
    values: {
      ...secret,
      value: secretValue,
    },
  });

  const onFormSubmit = (formData: Secret) => {
    if (secret.isShared) return;

    const data = isProtectionEnforced ? { ...formData, isProtected: true } : formData;
    // A new Secret has no choice to confirm when protection is enforced; an existing unprotected one still does,
    // since saving it is what makes its value unreadable.
    const isNewEnforcedSecret = isProtectionEnforced && !secret.isSaved;

    if (!secret.isProtected && data.isProtected && !isNewEnforcedSecret) {
      setConfirmCallback(() => () => saveForm(data));
    } else {
      saveForm(data);
    }
  };

  const saveForm = (formData: Secret) => {
    setIsShown(false);
    saveSecret(formData);
  };

  const onCancelClick = () => {
    setIsShown(false);
    onCancel();
  };

  const protectedIcon = secret.isProtected ? <IconLock size="16" /> : undefined;

  const showHideButton =
    (!secret.isProtected || canPeek) && !secret.isShared ? (
      <BitkitIconButton
        size="md"
        variant="secondary"
        label={isShown ? 'Hide' : 'Show'}
        icon={isShown ? IconEyeSlash : IconEye}
        onClick={() => setIsShown(!isShown)}
      />
    ) : undefined;

  const secretValueElement = () => {
    if (isSecretValueLoading) {
      return <Skeleton height="40" borderRadius="4" />;
    }
    if (secret.isEditing) {
      return (
        <BitkitTextArea
          label="Value"
          labelHidden
          size="md"
          autoresize
          rows={1}
          placeholder="Enter value"
          errorText={errors.value?.message}
          textareaProps={{
            ...ignore1PasswordProps,
            ...register('value', {
              required: 'This field is required.',
            }),
          }}
        />
      );
    }
    return (
      <BitkitTextInput
        optional
        size="md"
        label="Value"
        labelHidden
        state="readOnly"
        endElement={protectedIcon}
        endAddon={showHideButton}
        value={watch('value') || ''}
        inputProps={{ type: isShown ? 'text' : 'password' }}
      />
    );
  };

  const flags = [
    secret.isExpand ? 'Replace variables in inputs' : '',
    secret.isExpose ? 'Exposed for pull requests' : '',
    secret.isProtected && !isProtectionEnforced ? 'Protected' : '',
  ].filter(Boolean);

  const actions = () => {
    if (secret.isShared) {
      return (
        <BitkitToggletip
          text="Shared resources are managed at Workspace settings."
          learnMoreTarget="_blank"
          learnMoreUrl="https://docs.bitrise.io/en/bitrise-ci/getting-started/migrating-to-bitrise/migrating-from-jenkins-to-bitrise.html#environment-variables-and-secrets-on-bitrise-94446"
          button={secretSettingsUrl ? { href: secretSettingsUrl, children: 'Go to settings' } : undefined}
          wrapTrigger
        >
          <BitkitBadge>Shared</BitkitBadge>
        </BitkitToggletip>
      );
    }
    if (secret.isEditing) {
      // A new, unsaved Secret has nothing to remove yet; Cancel discards it.
      if (!secret.isSaved) {
        return null;
      }
      return (
        <BitkitControlButton
          isDanger
          size="md"
          icon={IconMinusCircle}
          label="Remove"
          onClick={() => onDelete(secret.key)}
        />
      );
    }
    return (
      <>
        <BitkitControlButton
          size="md"
          icon={IconPencil}
          label="Edit"
          onClick={() => {
            // Editing never reveals a protected value, and a leftover isShown would peek it as soon
            // as another row takes over editing.
            setIsShown(!secret.isProtected);
            onEdit?.(secret.key);
          }}
        />
        <BitkitControlButton
          isDanger
          size="md"
          icon={IconMinusCircle}
          label="Remove"
          onClick={() => onDelete(secret.key)}
        />
      </>
    );
  };

  return (
    <Box
      {...secretRowGrid(hasActionsColumn)}
      rowGap="12"
      paddingBlock="16"
      borderBottom="1px solid"
      borderColor="border/minimal"
      background="background/primary"
      asChild
    >
      <form noValidate onSubmit={handleSubmit(onFormSubmit, () => resetSave())}>
        <BitkitTextInput
          optional
          size="md"
          label="Key"
          labelHidden
          startElement={<IconDollar size="16" />}
          placeholder="Enter key"
          state={secret.isSaved ? 'readOnly' : undefined}
          errorText={errors?.key?.message}
          inputRef={ignore1Password}
          inputProps={register('key', {
            pattern: {
              value: /^[a-zA-Z_][a-zA-Z0-9_]*$/,
              message: "Use only letters, digits, and underscores, and don't start with a digit.",
            },
            validate: (v) => !isKeyUsed(v) || 'This key is already used!',
          })}
        />
        <Text color="text/tertiary" paddingBlockStart="8">
          =
        </Text>
        {secretValueElement()}
        {hasActionsColumn && (
          <Box display="flex" justifyContent="flex-end" alignItems="center" gap="4" minHeight="40" alignSelf="start">
            {actions()}
          </Box>
        )}

        {!secret.isEditing && flags.length > 0 && (
          <Text gridColumn="1 / 4" textStyle="body/sm/regular" color="text/secondary">
            {flags.join(' • ')}
          </Text>
        )}

        {secret.isEditing && (
          <Box gridColumn="1 / 4" display="flex" flexDirection="column" gap="12" paddingBlockStart="4">
            <Controller
              control={control}
              name="isExpand"
              render={({ field }) => (
                <BitkitCheckbox
                  labelText="Replace variables in inputs"
                  helperText="Enable this if you want to replace Env Vars in your input with the assigned value."
                  checked={!!field.value}
                  name={field.name}
                  state={secret.isProtected ? 'readOnly' : undefined}
                  onCheckedChange={({ checked }) => field.onChange(checked === true)}
                />
              )}
            />
            <Controller
              control={control}
              name="isExpose"
              render={({ field }) => (
                <BitkitCheckbox
                  labelText="Expose for pull requests"
                  helperText="Be careful, this is a potential security risk."
                  checked={!!field.value}
                  name={field.name}
                  state={secret.isProtected ? 'readOnly' : undefined}
                  onCheckedChange={({ checked }) => field.onChange(checked === true)}
                />
              )}
            />
            {!isProtectionEnforced && (
              <Controller
                control={control}
                name="isProtected"
                render={({ field }) => (
                  <BitkitCheckbox
                    labelText="Protected"
                    helperText="Value cannot be revealed or changed. Irreversible once saved. Delete to replace."
                    checked={!!field.value}
                    name={field.name}
                    state={secret.isProtected ? 'readOnly' : undefined}
                    onCheckedChange={({ checked }) => field.onChange(checked === true)}
                  />
                )}
              />
            )}
            <SecretErrorAlert error={saveError} operation="save" />
            <Box display="flex" gap="8" paddingBlockStart="4">
              <BitkitButton
                type="submit"
                size="md"
                state={saveLoading ? 'loading' : !watch('key') || !watch('value') ? 'disabled' : undefined}
              >
                Save
              </BitkitButton>
              <BitkitButton onClick={onCancelClick} size="md" variant="secondary">
                Cancel
              </BitkitButton>
            </Box>
          </Box>
        )}

        <BitkitDialog
          title="Save and protect Secret permanently?"
          dismissible={false}
          state={saveLoading ? 'loading' : undefined}
          open={!!confirmCallback}
          footerButtons={
            <>
              <BitkitButton
                variant="secondary"
                onClick={() => {
                  setValue('isProtected', false);
                  setConfirmCallback(undefined);
                }}
              >
                Cancel
              </BitkitButton>
              <BitkitButton
                variant="danger-primary"
                state={saveLoading ? 'loading' : undefined}
                onClick={() => {
                  confirmCallback?.();
                  setConfirmCallback(undefined);
                }}
              >
                Save and protect
              </BitkitButton>
            </>
          }
        >
          <Text>
            Making a Secret protected is irreversible. <br />
            To change the value, you will need to delete this Secret Environment Variable and create a new one.
          </Text>
        </BitkitDialog>
      </form>
    </Box>
  );
};

export default SecretCard;
