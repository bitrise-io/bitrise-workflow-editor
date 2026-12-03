import {
  BitkitAlert,
  BitkitButton,
  BitkitDialog,
  BitkitEmptyState,
  BitkitHeading,
  BitkitLink,
  IconLock,
  IconPlusCircle,
} from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { Text } from '@chakra-ui/react/text';
import { useCallback, useEffect, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';

import { Secret } from '@/core/models/Secret';
import GlobalProps from '@/core/utils/GlobalProps';
import PageProps from '@/core/utils/PageProps';
import useFeatureFlag from '@/hooks/useFeatureFlag';
import { useDeleteSecret, useSecrets } from '@/hooks/useSecrets';

import SecretCard from './SecretCard';
import SecretErrorAlert from './SecretErrorAlert';

const SecretsPage = () => {
  const appSlug = PageProps.appSlug();
  const workspaceSecretsPath = `/workspaces/${GlobalProps.workspaceSlug()}/settings/shared-resources`;
  const planSelectorPath = `/organization/${GlobalProps.workspaceSlug()}/credit_subscription/plan_selector_page`;
  const sharedSecretsAvailable = GlobalProps.workspace()?.sharedResourcesAvailable;

  const isProtectionEnforced = useFeatureFlag('enforce-protected-secrets');
  // Same key as the Monolith's workspace Secrets page, which shares this origin, so one dismissal covers both.
  const [isWriteOnlyAlertDismissed, setIsWriteOnlyAlertDismissed] = useLocalStorage(
    `secrets-write-only-alert-dismissed:${GlobalProps.userSlug()}`,
    false,
  );
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [appSecretList, setAppSecretList] = useState<Secret[]>([]);
  const [workspaceSecretList, setWorkspaceSecretList] = useState<Secret[]>([]);
  const { data: secrets } = useSecrets({ appSlug });

  useEffect(() => {
    if (secrets) {
      setWorkspaceSecretList(secrets.filter((secret) => secret.isShared));
      setAppSecretList(secrets.filter((secret) => !secret.isShared));
    }
  }, [secrets]);

  const {
    mutate: deleteSecret,
    error: deleteError,
    isPending: deleteLoading,
    reset: resetDelete,
  } = useDeleteSecret({
    appSlug,
    options: {
      onSuccess: (_, key) => {
        resetDelete();
        setDeleteId(null);
        setAppSecretList((items) => items.filter((secret) => secret.key !== key));
      },
    },
  });

  const handleEdit = useCallback(
    (id?: string | undefined) => () => {
      setAppSecretList((items) =>
        items?.map((secret) => ({
          ...secret,
          isEditing: secret.key === id,
        })),
      );
    },
    [],
  );

  const handleCancel = useCallback(() => {
    setAppSecretList((items) =>
      items.filter((secret) => secret.isSaved).map((secret) => ({ ...secret, isEditing: false })),
    );
  }, []);

  const handleDelete = useCallback(
    (id: string | null) => {
      if (id) {
        deleteSecret(id);
      }
    },
    [deleteSecret],
  );

  const handleSave = useCallback((changedSecret: Secret) => {
    setAppSecretList((items) =>
      items.map((secret) =>
        !secret.isSaved || secret.key === changedSecret.key
          ? { ...changedSecret, isEditing: false, isSaved: true }
          : secret,
      ),
    );
  }, []);

  const onAddClick = useCallback(() => {
    setAppSecretList((items) => [
      ...items,
      {
        key: '',
        value: '',
        isProtected: false,
        isExpand: false,
        isExpose: false,
        isKeyChangeable: false,
        isShared: false,
        isEditing: true,
        isSaved: false,
      },
    ]);
  }, []);

  const sharedSecretsBlock = () => {
    if (!sharedSecretsAvailable) {
      return (
        <BitkitLink
          display="inline-block"
          marginBlockStart="8"
          marginBlockEnd="24"
          colorVariant="purple"
          textStyle="body/md/regular"
          href={planSelectorPath}
        >
          Upgrade your plan
        </BitkitLink>
      );
    }
    return (
      <Box marginBlock="24">
        {workspaceSecretList.length === 0 && (
          <BitkitEmptyState
            headingText="Your shared secrets will appear here"
            icon={IconLock}
            data-clarity-unmask="true"
            bodyText="Shared resources are managed at Workspace settings"
          >
            <BitkitButton size="md" variant="secondary" href={workspaceSecretsPath}>
              Go to Settings
            </BitkitButton>
          </BitkitEmptyState>
        )}
        {workspaceSecretList.length > 0 &&
          workspaceSecretList.map((secret) => (
            <SecretCard
              appSlug={appSlug}
              key={secret.key}
              secret={secret}
              secretSettingsUrl={workspaceSecretsPath}
              onEdit={handleEdit(secret.key)}
              onCancel={handleCancel}
              onSave={handleSave}
              onDelete={() => setDeleteId(secret.key)}
              isKeyUsed={(key) => appSecretList.filter((s) => s.key !== secret.key).some((s) => s.key === key)}
            />
          ))}
      </Box>
    );
  };

  return (
    <Box padding="32">
      <BitkitHeading marginBlockEnd="12" data-clarity-unmask="true">
        Secret Environment Variables
      </BitkitHeading>
      <Text marginBlockEnd="24" data-clarity-unmask="true">
        {isProtectionEnforced
          ? "Secrets store sensitive values, like API keys and passwords, for your builds. Saved values can't be viewed again."
          : 'Secrets are not shown in the bitrise.yml. They are stored encrypted, and you can prevent them from being exposed on the UI by marking them as protected.'}{' '}
        <BitkitLink
          colorVariant="purple"
          href="https://docs.bitrise.io/en/bitrise-ci/getting-started/migrating-to-bitrise/migrating-from-jenkins-to-bitrise.html#environment-variables-and-secrets-on-bitrise-94446"
          isExternal
        >
          Learn more
        </BitkitLink>
      </Text>
      {!isProtectionEnforced && (
        <BitkitAlert
          variant="info"
          marginBlockEnd="24"
          data-clarity-unmask="true"
          titleText="We advise not to expose Secrets in pull requests"
          messageText="Be careful, anyone might be able to implement a workaround and log the value of the Secrets with a pull request."
        />
      )}
      {isProtectionEnforced && !isWriteOnlyAlertDismissed && (
        <BitkitAlert
          variant="info"
          marginBlockEnd="24"
          data-clarity-unmask="true"
          titleText="Secrets are now write-only"
          messageText="Secret values can't be viewed again in the UI or API. Builds still receive them, and the last four characters stay visible so you can tell secrets apart."
          action={{ label: 'Learn more', href: 'https://bitrise.io/platform/security-center', isExternal: true }}
          dismissible
          onClose={() => setIsWriteOnlyAlertDismissed(true)}
        />
      )}

      <BitkitHeading as="h4" paddingBlockEnd="8" data-clarity-unmask="true">
        Shared Secrets
      </BitkitHeading>
      <Text textStyle="body/md/regular" color="text/secondary" data-clarity-unmask="true">
        All projects have access to shared Secrets. If the same Secret is configured at a project level here, it will
        overwrite the shared resource. {sharedSecretsAvailable || '(Available with the Enterprise plans.)'}
      </Text>
      {sharedSecretsBlock()}

      <BitkitHeading as="h4" data-clarity-unmask="true">
        Project level Secrets
      </BitkitHeading>
      <Box marginBlockStart="16" marginBlockEnd="24">
        {appSecretList.map((secret) => (
          <SecretCard
            appSlug={appSlug}
            key={secret.key}
            secret={secret}
            onEdit={handleEdit(secret.key)}
            onCancel={handleCancel}
            onSave={handleSave}
            onDelete={() => setDeleteId(secret.key)}
            isKeyUsed={(key) =>
              appSecretList
                .filter((s) => !s.isShared)
                .filter((s) => s.key !== secret.key && !secret.isShared)
                .some((s) => s.key === key)
            }
          />
        ))}
      </Box>
      <BitkitButton
        variant="secondary"
        icon={IconPlusCircle}
        size="md"
        marginBottom="24"
        onClick={onAddClick}
        data-clarity-unmask="true"
      >
        Add new
      </BitkitButton>

      {/* Tagged per static child rather than on the Dialog, matching the delete workflow / delete
          step bundle dialogs: a future body addition then stays masked until reviewed. */}
      <BitkitDialog
        title="Delete Secret?"
        size="sm"
        dismissible={false}
        state={deleteLoading ? 'loading' : undefined}
        open={Boolean(deleteId)}
        footerButtons={
          <>
            <BitkitButton variant="secondary" onClick={() => setDeleteId(null)} data-clarity-unmask="true">
              Cancel
            </BitkitButton>
            <BitkitButton
              variant="danger-primary"
              state={deleteLoading ? 'loading' : undefined}
              onClick={() => handleDelete(deleteId)}
              data-clarity-unmask="true"
            >
              Delete secret
            </BitkitButton>
          </>
        }
      >
        <SecretErrorAlert error={deleteError} operation="delete" />
        <Text data-clarity-unmask="true">
          Make sure to delete this Secret Environment Variable only if you no longer use it in Steps. <br />
          This action cannot be undone.
        </Text>
      </BitkitDialog>
    </Box>
  );
};

export default SecretsPage;
