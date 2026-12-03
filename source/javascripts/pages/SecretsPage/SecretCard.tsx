import {
  BitkitAlert,
  BitkitBadge,
  BitkitButton,
  BitkitCheckbox,
  BitkitDialog,
  BitkitIconButton,
  BitkitTextArea,
  BitkitTextInput,
  BitkitToggletip,
  IconEye,
  IconEyeSlash,
  IconLock,
  IconMinusCircle,
  IconPencil,
  rem,
} from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { Card } from '@chakra-ui/react/card';
import { Skeleton } from '@chakra-ui/react/skeleton';
import { Text } from '@chakra-ui/react/text';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { Secret } from '@/core/models/Secret';
import useFeatureFlag from '@/hooks/useFeatureFlag';
import { useSecretValue, useUpsertSecret } from '@/hooks/useSecrets';

import SecretErrorAlert from './SecretErrorAlert';

interface SecretCardProps {
  appSlug: string;
  secret: Secret;
  onEdit: (id: string) => void;
  onCancel: () => void;
  onDelete: (id: string) => void;
  onSave: (secret: Secret) => void;
  isKeyUsed: (key: string) => boolean;
  secretSettingsUrl?: string;
}

const SecretCard = (props: SecretCardProps) => {
  const { onEdit, onCancel, onSave, onDelete, secret, appSlug, isKeyUsed, secretSettingsUrl } = props;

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
          rows={1}
          errorText={errors.value?.message}
          textareaProps={register('value', {
            required: 'This field is required.',
          })}
        />
      );
    }
    return (
      <BitkitTextInput
        optional
        size="md"
        state="readOnly"
        endElement={protectedIcon}
        endAddon={showHideButton}
        value={watch('value') || ''}
        inputProps={{ type: isShown ? 'text' : 'password' }}
      />
    );
  };

  return (
    <Card.Root marginBlockEnd="16" paddingSize="md">
      <Card.Body>
        <Box asChild width="100%" display="flex" gap="12" flexDirection="column">
          <form noValidate onSubmit={handleSubmit(onFormSubmit, () => resetSave())}>
            <Box width="100%" display="flex" gap="8">
              <Box flexGrow="1" display="grid" gridTemplateColumns="1fr auto 1fr" gap="8" alignItems="start">
                <BitkitTextInput
                  optional
                  flexGrow="1"
                  size="md"
                  state={secret.isSaved ? 'readOnly' : undefined}
                  errorText={errors?.key?.message}
                  inputProps={register('key', {
                    pattern: {
                      value: /^[a-zA-Z_][a-zA-Z0-9_]*$/,
                      message: "Use only letters, digits, and underscores, and don't start with a digit.",
                    },
                    validate: (v) => !isKeyUsed(v) || 'This key is already used!',
                  })}
                />
                <Box as="span" lineHeight={rem(40)}>
                  =
                </Box>
                {secretValueElement()}
              </Box>
              {secret.isShared ? (
                <Box width={rem(88)} display="flex" alignItems="center" justifyContent="center">
                  <BitkitToggletip
                    text="Shared resources are managed at Workspace settings."
                    learnMoreTarget="_blank"
                    learnMoreUrl="https://docs.bitrise.io/en/bitrise-ci/getting-started/migrating-to-bitrise/migrating-from-jenkins-to-bitrise.html#environment-variables-and-secrets-on-bitrise-94446"
                    button={
                      secretSettingsUrl
                        ? {
                            href: secretSettingsUrl,
                            children: 'Go to settings',
                          }
                        : undefined
                    }
                    wrapTrigger
                  >
                    <BitkitBadge>Shared</BitkitBadge>
                  </BitkitToggletip>
                </Box>
              ) : (
                <>
                  {!secret.isEditing && (
                    <Box display="flex">
                      <BitkitIconButton
                        icon={IconPencil}
                        label="Edit secret"
                        size="md"
                        variant="tertiary"
                        marginInlineStart="8"
                        onClick={() => {
                          // Editing never reveals a protected value, and a leftover isShown would peek it as soon
                          // as another card takes over editing.
                          setIsShown(!secret.isProtected);
                          onEdit?.(secret.key);
                        }}
                      />
                      <BitkitIconButton
                        icon={IconMinusCircle}
                        label="Delete secret"
                        size="md"
                        variant="danger-tertiary"
                        onClick={() => onDelete(secret.key)}
                      />
                    </Box>
                  )}
                </>
              )}
            </Box>
            {!secret.isEditing && (
              <Text color="text/secondary">
                {[
                  secret.isExpand ? 'Variables are replaced in inputs' : '',
                  secret.isExpose ? 'Exposed for pull requests' : '',
                  secret.isProtected && !isProtectionEnforced ? 'Protected' : '',
                ]
                  .filter((s) => s)
                  .join(' • ')}
              </Text>
            )}
            {secret.isEditing && (
              <Box display="flex" flexDirection="column" marginBlock="16" gap="16">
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
                      helperText={
                        isProtectionEnforced
                          ? 'Lets pull request builds use this secret.'
                          : 'Be careful, this is a potential security risk.'
                      }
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
                {isProtectionEnforced && watch('isExpose') && (
                  <BitkitAlert
                    variant="warning"
                    messageText="Only expose this secret if you trust everyone who can open a pull request."
                  />
                )}
                <SecretErrorAlert error={saveError} operation="save" />
                <Box display="flex" justifyContent="space-between">
                  <Box display="flex" gap="16">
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
                  <BitkitButton size="md" variant="danger-secondary" onClick={() => onDelete(secret.key)}>
                    Delete secret
                  </BitkitButton>
                </Box>
              </Box>
            )}
          </form>
        </Box>
      </Card.Body>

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
    </Card.Root>
  );
};

export default SecretCard;
