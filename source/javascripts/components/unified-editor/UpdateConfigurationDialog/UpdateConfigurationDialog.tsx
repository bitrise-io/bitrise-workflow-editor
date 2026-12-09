import {
  BitkitAlert,
  BitkitButton,
  BitkitControlButton,
  BitkitDialog,
  BitkitLink,
  BitkitSectionHeading,
  createBitkitToast,
  IconCopy,
  IconDownload,
} from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { Card } from '@chakra-ui/react/card';
import { Table } from '@chakra-ui/react/table';
import { Text } from '@chakra-ui/react/text';
import { useEffect, useState } from 'react';
import { useCopyToClipboard } from 'usehooks-ts';

import { trackCopyYmlClicked, trackDownloadYmlClicked } from '@/core/analytics/ConfigManagementAnalytics';
import { getFileYmlString, getYmlString } from '@/core/stores/BitriseYmlStore';
import { downloadYml } from '@/core/utils/CommonUtils';
import GitProviderAuthorization from '@/core/utils/GitProviderAuthorization';
import PageProps from '@/core/utils/PageProps';
import useBitriseYmlStore from '@/hooks/useBitriseYmlStore';
import useChangedModules, { moduleCountLabel } from '@/hooks/useChangedModules';
import { PushRefusal } from '@/hooks/usePushBranch';

import ChangedModulesNote from '../ChangedModulesNote/ChangedModulesNote';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  /** Why the editor couldn't push for the user, shown with the way out of it when there is one. */
  pushRefusal?: PushRefusal;
};

type ChangedFileRow = {
  key: string;
  name: string;
  getContent: () => string;
};

type PushRefusalAlertProps = {
  pushRefusal: PushRefusal;
  repository: string;
  isCopiedOrDownloaded: boolean;
};

const PushRefusalAlert = ({ pushRefusal, repository, isCopiedOrDownloaded }: PushRefusalAlertProps) => {
  const providerName = GitProviderAuthorization.providerName();
  const isGitHubApp = GitProviderAuthorization.isGitHubApp();
  const reloadWarning = `Download or copy your changes first, ${isGitHubApp ? 'authorizing' : 'connecting'} reloads the page.`;
  const authorizeAction = GitProviderAuthorization.isAvailable()
    ? {
        label: GitProviderAuthorization.actionLabel(),
        onClick: () => GitProviderAuthorization.start(),
        state: isCopiedOrDownloaded ? undefined : ('disabled' as const),
      }
    : undefined;

  switch (pushRefusal) {
    case 'provider_reauth_required':
      return (
        <BitkitAlert
          variant="info"
          titleText={`Save straight to ${providerName}`}
          messageText={`${isGitHubApp ? 'Authorize the Bitrise GitHub App' : `Connect your ${providerName} account`} to push directly. ${reloadWarning}`}
          action={authorizeAction}
        />
      );
    case 'sso_authorization_required':
      return (
        <BitkitAlert
          variant="info"
          titleText="GitHub SSO authorization required"
          messageText={
            <>
              Start an{' '}
              <BitkitLink href="https://github.com/settings/organizations" isExternal isUnderlined>
                SSO session on GitHub
              </BitkitLink>
              , then {isGitHubApp ? 'authorize again' : 'reconnect'} to push directly. {reloadWarning}
            </>
          }
          action={authorizeAction}
        />
      );
    case 'no_push_access':
      return (
        <BitkitAlert
          variant="info"
          titleText={`No write access on ${providerName}`}
          messageText={`Your ${providerName} account can't push to ${repository}, so save your changes by hand. A repository admin can give you write access.`}
        />
      );
    case 'push_as_user_unsupported':
      return (
        <BitkitAlert
          variant="info"
          titleText="Saving straight to the repository isn't available"
          messageText={`Bitrise can't push to ${repository} under your own account, so save your changes by hand.`}
        />
      );
  }
};

const UpdateConfigurationDialog = ({ isOpen, onClose, pushRefusal }: Props) => {
  const [, copyToClipboard] = useCopyToClipboard();
  const { defaultBranch, gitRepoSlug } = PageProps.app() ?? {};
  const configBranch = useBitriseYmlStore((s) => s.configBranch);
  const [isCopiedOrDownloaded, setIsCopiedOrDownloaded] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setIsCopiedOrDownloaded(false);
    }
  }, [isOpen]);

  const isModular = useBitriseYmlStore((s) => Boolean(s.tree));
  const changedModules = useChangedModules();

  // Single config → one synthetic "bitrise.yml" row (the whole config); modular → one row per changed module file.
  const rows: ChangedFileRow[] = isModular
    ? changedModules.map(({ nodeId, path }) => ({
        key: nodeId,
        name: path,
        getContent: () => getFileYmlString(nodeId),
      }))
    : [{ key: 'bitrise.yml', name: 'bitrise.yml', getContent: getYmlString }];

  const handleDownload = (row: ChangedFileRow) => {
    trackDownloadYmlClicked('git', 'update_configuration_yml_modal');
    downloadYml(row.getContent(), row.name);
    setIsCopiedOrDownloaded(true);
  };

  const handleCopy = (row: ChangedFileRow) => {
    trackCopyYmlClicked('git', 'update_configuration_yml_modal');
    copyToClipboard(row.getContent()).then((isCopied) => {
      if (isCopied) {
        createBitkitToast({
          titleText: 'Copied to clipboard',
          messageText:
            "Commit the content of the current configuration YAML file to the project's repository before updating the setting.",
          variant: 'success',
        });
        setIsCopiedOrDownloaded(true);
      } else {
        createBitkitToast({
          titleText: 'Failed to copy to clipboard',
          messageText: 'Something went wrong while copying the configuration YAML content.',
          variant: 'critical',
        });
      }
    });
  };

  return (
    <BitkitDialog
      title="Update configuration YAML"
      open={isOpen}
      onOpenChange={({ open }) => {
        if (!open) onClose();
      }}
      footerContent={
        pushRefusal && (
          <PushRefusalAlert
            pushRefusal={pushRefusal}
            repository={gitRepoSlug ?? 'this repository'}
            isCopiedOrDownloaded={isCopiedOrDownloaded}
          />
        )
      }
      footerButtons={
        <>
          <BitkitButton variant="secondary" onClick={onClose}>
            Cancel
          </BitkitButton>
          <BitkitButton state={!isCopiedOrDownloaded ? 'disabled' : undefined} onClick={onClose}>
            Done
          </BitkitButton>
        </>
      }
    >
      <Box display="flex" flexDirection="column" gap="24">
        <ChangedModulesNote />

        <Text textStyle="body/lg/regular" color="text/body">
          {isModular ? (
            'You need to re-create the changes in the relevant configuration file on your Git repository.'
          ) : (
            <>
              You need to update the content of the configuration YAML in the {gitRepoSlug} repository&apos;s{' '}
              {configBranch ?? defaultBranch} branch.
            </>
          )}
        </Text>

        <Box display="flex" flexDirection="column" gap="24">
          <BitkitSectionHeading label={isModular ? moduleCountLabel(changedModules.length) : 'Changed configuration'} />
          <Card.Root elevation={false} overflow="hidden">
            {/* The table pads its own cells, so the body adds none. */}
            <Card.Body padding="0">
              <Table.Root variant="borderless" size="md">
                <Table.Body>
                  {rows.map((row) => (
                    <Table.Row key={row.key}>
                      <Table.Cell>{row.name}</Table.Cell>
                      <Table.Cell display="flex" alignItems="center" justifyContent="flex-end" gap="8">
                        <BitkitControlButton
                          icon={IconDownload}
                          label="Download changed version"
                          onClick={() => handleDownload(row)}
                        />
                        <BitkitControlButton
                          icon={IconCopy}
                          label="Copy changed configuration"
                          onClick={() => handleCopy(row)}
                        />
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </Card.Body>
          </Card.Root>
        </Box>
      </Box>
    </BitkitDialog>
  );
};

export default UpdateConfigurationDialog;
