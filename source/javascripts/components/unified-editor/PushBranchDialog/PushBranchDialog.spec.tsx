/**
 * @jest-environment jsdom
 */
import { BitkitProvider } from '@bitrise/bitkit-v2';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { initializeBitriseYmlDocument } from '@/core/stores/BitriseYmlStore';
import { PushError } from '@/hooks/usePushBranch';

import PushBranchDialog from './PushBranchDialog';

// The bitkit barrel also exports a markdown component, and `react-markdown`'s ESM dependency tree is
// not transformed for tests. Nothing here renders markdown, so stub it at the leaf.
jest.mock('react-markdown', () => ({ __esModule: true, default: () => null }));

const PROTECTED_MAIN: PushError = {
  message: "GitHub's branch protection rules don't let you push to main.",
  protectedBranch: 'main',
};

function renderDialog(pushError: PushError) {
  return render(
    <BitkitProvider>
      <PushBranchDialog
        isOpen
        onClose={jest.fn()}
        pushError={pushError}
        onPush={jest.fn()}
        onManualUpdate={jest.fn()}
      />
    </BitkitProvider>,
  );
}

describe('PushBranchDialog', () => {
  beforeEach(() => {
    initializeBitriseYmlDocument({
      ymlString: 'format_version: "13"\n',
      version: '',
      branch: 'main',
      commitSha: 'sha',
    });
  });

  it('switches to a new branch from a protected branch refusal and drops the refusal', async () => {
    renderDialog(PROTECTED_MAIN);

    await screen.findByText(PROTECTED_MAIN.message);
    await userEvent.click(screen.getByRole('button', { name: 'Push to a new branch' }));

    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'New branch' }).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Branch name' }).value).toBe('');
    expect(screen.queryByText(PROTECTED_MAIN.message)).toBeNull();
  });

  it('keeps the commit message and moves focus to the branch name when switching to a new branch', async () => {
    renderDialog(PROTECTED_MAIN);

    const commitMessage = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Commit message' });
    await userEvent.clear(commitMessage);
    await userEvent.type(commitMessage, 'Add the deploy workflow');
    await userEvent.click(screen.getByRole('button', { name: 'Push to a new branch' }));
    await userEvent.keyboard('release/2.0');

    expect(commitMessage.value).toBe('Add the deploy workflow');
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Branch name' }).value).toBe('release/2.0');
  });

  it('does not offer a new branch when the refused branch was already a new one', async () => {
    const message = "GitHub's branch protection rules don't let you push to release/1.0.";
    renderDialog({ message, protectedBranch: 'release/1.0' });
    await userEvent.click(await screen.findByRole('radio', { name: 'New branch' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Branch name' }), 'release/1.0');

    expect(screen.getByText(message)).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Push to a new branch' })).toBeNull();
  });
});
