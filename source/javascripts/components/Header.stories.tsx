import { Meta, StoryObj } from '@storybook/react-vite';
import { set } from 'es-toolkit/compat';
import { http, HttpResponse } from 'msw';

import { baseYaml, remoteYaml, yourYaml } from '@/components/ConfigMergeDialog/ConfigMergeDialog.mocks';
import { pushBranchMergeConflict } from '@/components/unified-editor/PushBranchDialog/PushBranchDialog.mswMocks';
import { getBranches, getCiConfig } from '@/components/unified-editor/SwitchBranchDialog/SwitchBranchDialog.mswMocks';
import BitriseYmlApi from '@/core/api/BitriseYmlApi';
import YmlUtils from '@/core/utils/YmlUtils';
import { getYmlSettings } from '@/pages/YmlPage/components/ConfigurationYmlStorage.mswMocks';

import Header from './Header';

export default {
  component: Header,

  beforeEach({ msw }) {
    msw.use(getBranches(), getCiConfig(), getYmlSettings());
  },
} as Meta<typeof Header>;

type Story = StoryObj<typeof Header>;

export const Website: Story = {};

// The case that stresses the trail. The Breadcrumb recipe hands `minWidth: 0` only to the crumb with
// nothing after it — here the fixed "CI configuration" — so the project name cannot shrink or
// truncate, and it pushes ConfigSettingsMenu towards the `overflow: hidden` edge of the header's
// breadcrumb slot. Worth a look around 1280px.
export const WebsiteWithLongProjectName: Story = {
  beforeEach: () => {
    window.parent.pageProps = {
      abilities: { canRunBuilds: true },
      limits: { uniqueStepLimit: undefined, isPipelinesAvailable: true },
      project: {
        slug: 'asd-123',
        name: 'a-very-long-mobile-project-name',
        defaultBranch: 'main',
        buildTriggerToken: 'bt-1',
      },
    };
  },
};

export const CLI: Story = {
  beforeEach: () => {
    window.env.MODE = 'CLI';
    window.parent.pageProps = undefined;
    window.parent.globalProps = undefined;
  },
};

export const InvalidYml: Story = {
  parameters: {
    bitriseYmlStore: {
      validationStatus: 'invalid',
    },
  },
};

// Save changes, then Push changes: the push is rejected with a conflict and Review changes opens.
export const PushMergeConflict: Story = {
  beforeEach({ msw }) {
    msw.use(
      getYmlSettings({ uses_repository_yml: true }),
      pushBranchMergeConflict(),
      http.get(BitriseYmlApi.ciConfigPath({ projectSlug: ':slug' }), () => HttpResponse.text(remoteYaml)),
    );
    set(window, 'localFeatureFlags.enable-branch-switching', true);
    return () => set(window, 'localFeatureFlags.enable-branch-switching', false);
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
