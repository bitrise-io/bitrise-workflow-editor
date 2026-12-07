import {
  BitkitAlert,
  BitkitButton,
  BitkitControlButton,
  BitkitDialog,
  BitkitSectionHeading,
  createBitkitToast,
  IconCopy,
  IconDownload,
} from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { Card } from '@chakra-ui/react/card';
import { Table } from '@chakra-ui/react/table';
import { Text } from '@chakra-ui/react/text';
import { union } from 'es-toolkit';
import { useEffect, useState } from 'react';
import { useCopyToClipboard } from 'usehooks-ts';

import { trackCopyYmlClicked, trackDownloadYmlClicked } from '@/core/analytics/ConfigManagementAnalytics';
import { getFileYmlString, getYmlString } from '@/core/stores/BitriseYmlStore';
import { downloadYml } from '@/core/utils/CommonUtils';
import GitHubAppAuthorization from '@/core/utils/GitHubAppAuthorization';
import PageProps from '@/core/utils/PageProps';
import useBitriseYmlStore from '@/hooks/useBitriseYmlStore';
import useChangedModules, { moduleCountLabel } from '@/hooks/useChangedModules';

import ChangedModulesNote from '../ChangedModulesNote/ChangedModulesNote';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  offersGitHubAppAuthorization?: boolean;
};

type ChangedFileRow = {
  key: string;
  name: string;
  getContent: () => string;
};

const UpdateConfigurationDialog = ({ isOpen, onClose, offersGitHubAppAuthorization = false }: Props) => {
  const [, copyToClipboard] = useCopyToClipboard();
  const { defaultBranch, gitRepoSlug } = PageProps.app() ?? {};
  const configBranch = useBitriseYmlStore((s) => s.configBranch);
  const [takenRowKeys, setTakenRowKeys] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) {
      setTakenRowKeys([]);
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

  const isCopiedOrDownloaded = takenRowKeys.length > 0;
  const isEveryRowTaken = rows.every((row) => takenRowKeys.includes(row.key));
  const markTaken = (row: ChangedFileRow) => setTakenRowKeys((keys) => union(keys, [row.key]));

  const handleDownload = (row: ChangedFileRow) => {
    trackDownloadYmlClicked('git', 'update_configuration_yml_modal');
    downloadYml(row.getContent(), row.name);
    markTaken(row);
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
        markTaken(row);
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
        offersGitHubAppAuthorization && (
          <BitkitAlert
            variant="info"
            titleText="Save straight to GitHub"
            messageText="Authorize the Bitrise GitHub App so the editor can push your changes for you. Authorizing reloads the page and you lose unsaved changes. Download or copy your changed files first."
            action={{
              label: 'Authorize GitHub',
              onClick: () => GitHubAppAuthorization.start({ skipLeavePrompt: isEveryRowTaken }),
              state: isCopiedOrDownloaded ? undefined : 'disabled',
            }}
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
