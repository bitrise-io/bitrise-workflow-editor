import { Meta, StoryObj } from '@storybook/react-vite';
import { set } from 'es-toolkit/compat';
import { delay, http, HttpResponse } from 'msw';

import { TreeNode } from '@/core/models/Tree';
import { bitriseYmlStore, initializeModularConfig, updateFileDocument } from '@/core/stores/BitriseYmlStore';
import YmlUtils from '@/core/utils/YmlUtils';
import { getCiConfig } from '@/pages/YmlPage/components/ConfigurationYmlStorage.mswMocks';

import UpdateConfigurationDialog from './UpdateConfigurationDialog';

const formatYml = () => {
  return http.post('/api/cli/format', async () => {
    await delay();
    return new HttpResponse('formatted ciConfigYml content from API', {
      status: 200,
    });
  });
};

const SHA = 'a1b2c3d4e5f6789012345678901234567890abcd';

const moduleLeaf = (nodeId: string, path: string): TreeNode => ({
  nodeId,
  path,
  contents: `# ${path}\n`,
  source: { path, repository: null, branch: null, tag: null, commit: null },
  commitSha: SHA,
  editable: true,
  includes: [],
});

const MODULAR_ROOT: TreeNode = {
  nodeId: 'n_root',
  path: 'bitrise.yml',
  contents: 'format_version: "13"\n',
  source: null,
  commitSha: SHA,
  editable: true,
  includes: [
    moduleLeaf('n_pipelines', 'ci_config/pipelines/pipelines.yml'),
    moduleLeaf('n_workflows', 'ci_config/workflows/workflows.yml'),
  ],
};

export default {
  component: UpdateConfigurationDialog,
  args: {
    isOpen: true,
  },
  argTypes: {
    onClose: { type: 'function' },
  },
  // Stories share the module-level store; start each one from a single (non-modular) config.
  beforeEach: ({ msw }) => {
    msw.use(formatYml(), getCiConfig());
    bitriseYmlStore.setState({ tree: undefined, files: {} });
  },
} as Meta<typeof UpdateConfigurationDialog>;

type Story = StoryObj<typeof UpdateConfigurationDialog>;

export const Default: Story = {};

const onProvider = (gitProvider: string) => () => {
  set(window, 'parent.pageProps.project.gitProvider', gitProvider);
  set(window, 'parent.pageProps.project.gitRepoSlug', 'my-org/my-repo');
};

export const ProviderReauthRequired: Story = {
  args: {
    pushRefusal: 'provider_reauth_required',
  },
  beforeEach: onProvider('github-app'),
};

export const GitLabConnectionRequired: Story = {
  args: {
    pushRefusal: 'provider_reauth_required',
  },
  beforeEach: onProvider('gitlab-self-hosted'),
};

export const BitbucketConnectionRequired: Story = {
  args: {
    pushRefusal: 'provider_reauth_required',
  },
  beforeEach: onProvider('bitbucket'),
};

export const SsoAuthorizationRequired: Story = {
  args: {
    pushRefusal: 'sso_authorization_required',
  },
  beforeEach: onProvider('github-app'),
};

export const SsoAuthorizationRequiredOnGitHubOAuth: Story = {
  args: {
    pushRefusal: 'sso_authorization_required',
  },
  beforeEach: onProvider('github'),
};

export const NoPushAccess: Story = {
  args: {
    pushRefusal: 'no_push_access',
  },
  beforeEach: onProvider('github-app'),
};

export const PushAsUserUnsupported: Story = {
  args: {
    pushRefusal: 'push_as_user_unsupported',
  },
  beforeEach: onProvider('github-self-hosted'),
};

export const Failed: Story = {
  beforeEach({ msw }) {
    msw.use(
      formatYml(),
      getCiConfig(
        'config (/tmp/config20241207-26-5782vz.yaml) is not valid: trigger item #1: non-existent workflow defined as trigger target: primary',
      ),
    );
  },
};

export const Modular: Story = {
  beforeEach: () => {
    initializeModularConfig({
      root: MODULAR_ROOT,
      branch: 'main',
      commitSha: SHA,
    });
    // Make both module files dirty so they show up as changed modules.
    updateFileDocument('n_pipelines', ({ doc }) => {
      YmlUtils.setIn(doc, ['pipelines', 'pl-1'], {});
      return doc;
    });
    updateFileDocument('n_workflows', ({ doc }) => {
      YmlUtils.setIn(doc, ['workflows', 'wf-1'], {});
      return doc;
    });
  },
};
