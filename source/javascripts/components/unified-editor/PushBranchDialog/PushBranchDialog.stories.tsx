import { BitkitButton } from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { useDisclosure } from '@chakra-ui/react/hooks';
import { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { useRef, useState } from 'react';

import ConfigMergeDialog from '@/components/ConfigMergeDialog/ConfigMergeDialog';
import { baseYaml, remoteYaml, yourYaml } from '@/components/ConfigMergeDialog/ConfigMergeDialog.mocks';
import PushBranchDialog from '@/components/unified-editor/PushBranchDialog/PushBranchDialog';
import UpdateConfigurationDialog from '@/components/unified-editor/UpdateConfigurationDialog/UpdateConfigurationDialog';
import BitriseYmlApi from '@/core/api/BitriseYmlApi';
import YmlUtils from '@/core/utils/YmlUtils';
import useBitriseYmlStore from '@/hooks/useBitriseYmlStore';
import usePushBranch, { PushRefusal } from '@/hooks/usePushBranch';

import { pushBranch, pushBranchMergeConflict, pushBranchRefused } from './PushBranchDialog.mswMocks';

function StoryWrapper({ onMergeConflict }: { onMergeConflict?: (branch: string, message: string) => void }) {
  const { open: isOpen, onOpen, onClose } = useDisclosure({ defaultOpen: true });
  const { open: isUpdateConfigOpen, onOpen: openUpdateConfig, onClose: closeUpdateConfig } = useDisclosure();
  const [pushRefusal, setPushRefusal] = useState<PushRefusal>();
  const conflictBranch = useRef<string>();
  const lastPushMessage = useRef('');

  const {
    isPushPending,
    pushBranch: push,
    pushError,
    clearPushError,
  } = usePushBranch({
    onSuccess: onClose,
    onMergeConflict: (branch) => {
      conflictBranch.current = branch;
      onClose();
    },
    onPushRefused: (refusal) => {
      setPushRefusal(refusal);
      onClose();
      openUpdateConfig();
    },
  });

  return (
    <Box padding="24">
      <BitkitButton onClick={onOpen}>Save changes</BitkitButton>
      <PushBranchDialog
        isOpen={isOpen}
        onClose={() => {
          clearPushError();
          onClose();
        }}
        isPushPending={isPushPending}
        pushError={pushError}
        onPush={(values) => {
          lastPushMessage.current = values.message;
          push(values);
        }}
        onManualUpdate={openUpdateConfig}
        onCloseComplete={() => {
          if (conflictBranch.current === undefined) return;
          onMergeConflict?.(conflictBranch.current, lastPushMessage.current);
          conflictBranch.current = undefined;
        }}
      />
      <UpdateConfigurationDialog isOpen={isUpdateConfigOpen} onClose={closeUpdateConfig} pushRefusal={pushRefusal} />
    </Box>
  );
}

function MergeConflictStory() {
  const configBranch = useBitriseYmlStore((s) => s.configBranch);
  const { open: isMergeOpen, onOpen: openMerge, onClose: closeMerge } = useDisclosure();
  const [mergeContext, setMergeContext] = useState<{
    targetBranch: string;
    isNewTargetBranch: boolean;
    pushMessage: string;
  }>();

  return (
    <>
      <StoryWrapper
        onMergeConflict={(branch, message) => {
          setMergeContext({
            targetBranch: branch,
            isNewTargetBranch: branch !== configBranch,
            pushMessage: message,
          });
          openMerge();
        }}
      />
      {mergeContext && (
        <ConfigMergeDialog
          isOpen={isMergeOpen}
          onClose={closeMerge}
          targetBranch={mergeContext.targetBranch}
          isNewTargetBranch={mergeContext.isNewTargetBranch}
          pushMessage={mergeContext.pushMessage}
        />
      )}
    </>
  );
}

const meta: Meta<typeof PushBranchDialog> = {
  component: PushBranchDialog,

  beforeEach({ msw }) {
    msw.use(pushBranch());
  },

  parameters: {
    bitriseYmlStore: {
      configBranch: 'main',
      configCommitSha: 'abc123',
    },
  },

  render: () => <StoryWrapper />,
};

export default meta;

type Story = StoryObj<typeof PushBranchDialog>;

export const Default: Story = {};

export const NewBranch: Story = {
  beforeEach({ msw }) {
    msw.use(pushBranch(undefined, 'https://github.com/owner/repo/compare/main...feature-x?expand=1'));
  },
};

export const Error: Story = {
  beforeEach({ msw }) {
    msw.use(pushBranch('Failed to push changes to branch'));
  },
};

export const BranchProtected: Story = {
  beforeEach({ msw }) {
    msw.use(pushBranchRefused('branch_protected'));
  },
};

export const NoPushAccess: Story = {
  beforeEach({ msw }) {
    msw.use(pushBranchRefused('no_push_access'));
  },
};

export const SsoAuthorizationRequired: Story = {
  beforeEach({ msw }) {
    msw.use(pushBranchRefused('sso_authorization_required'));
  },
};

export const ProviderReauthRequired: Story = {
  beforeEach({ msw }) {
    msw.use(pushBranchRefused('provider_reauth_required', 400));
  },
};

export const MergeConflict: Story = {
  render: () => <MergeConflictStory />,

  beforeEach({ msw }) {
    msw.use(
      pushBranchMergeConflict(),
      http.get(BitriseYmlApi.ciConfigPath({ projectSlug: ':slug' }), () => HttpResponse.text(remoteYaml)),
    );
  },

  parameters: {
    bitriseYmlStore: {
      configBranch: 'main',
      configCommitSha: 'abc123',
      ymlDocument: YmlUtils.toDoc(yourYaml),
      savedYmlDocument: YmlUtils.toDoc(baseYaml),
      savedYmlVersion: '',
    },
  },
};
