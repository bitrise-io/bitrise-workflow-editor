/**
 * @jest-environment jsdom
 */
import { BitkitProvider } from '@bitrise/bitkit-v2';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import SecretsPage from './SecretsPage';

// The bitkit barrel also exports a markdown component, and `react-markdown`'s ESM dependency tree is
// not transformed for tests. Nothing here renders markdown, so stub it at the leaf.
jest.mock('react-markdown', () => ({ __esModule: true, default: () => null }));

// The real module reads `window.env`, which Jest doesn't have.
jest.mock('@/core/utils/PageProps', () => ({ __esModule: true, default: { appSlug: () => 'app-slug' } }));

// A stable reference, since the page copies the list into state whenever it changes.
const mockSecrets: never[] = [];

jest.mock('@/hooks/useSecrets', () => ({
  useSecrets: () => ({ data: mockSecrets }),
  useDeleteSecret: () => ({ mutate: jest.fn(), error: null, isPending: false, reset: jest.fn() }),
}));

const OLD_ALERT_TITLE = 'We advise not to expose Secrets in pull requests';
const WRITE_ONLY_ALERT_TITLE = 'Secrets are now write-only';

const renderPage = () =>
  render(
    <BitkitProvider>
      <SecretsPage />
    </BitkitProvider>,
  );

describe('SecretsPage', () => {
  beforeEach(() => {
    window.globalProps = {
      user: { slug: 'user-slug', username: 'user' },
      account: { slug: 'workspace-slug', name: 'Workspace' },
    };
  });

  afterEach(() => {
    window.localFeatureFlags = {};
    window.globalProps = undefined;
    localStorage.clear();
  });

  it('advises against exposing Secrets in pull requests', () => {
    renderPage();

    expect(screen.getByText(OLD_ALERT_TITLE)).not.toBeNull();
    expect(screen.queryByText(WRITE_ONLY_ALERT_TITLE)).toBeNull();
    expect(screen.getByText(/by marking them as protected\./)).not.toBeNull();
  });

  describe('when protection is enforced', () => {
    beforeEach(() => {
      window.localFeatureFlags = { 'enforce-protected-secrets': true };
    });

    it('announces write-only Secrets instead of the pull request advice', () => {
      renderPage();

      expect(screen.getByText(WRITE_ONLY_ALERT_TITLE)).not.toBeNull();
      expect(screen.getByText(/Saved values can't be viewed again\./)).not.toBeNull();
      const hrefs = screen.getAllByRole('link', { name: /Learn more/ }).map((link) => link.getAttribute('href'));
      expect(hrefs).toContain('https://bitrise.io/platform/security-center');
      expect(screen.queryByText(OLD_ALERT_TITLE)).toBeNull();
    });

    it('remembers the dismissal for the user, in the key the Monolith uses', async () => {
      const { unmount } = renderPage();

      await userEvent.click(screen.getByRole('button', { name: /close/i }));
      expect(screen.queryByText(WRITE_ONLY_ALERT_TITLE)).toBeNull();
      expect(localStorage.getItem('secrets-write-only-alert-dismissed:user-slug')).toBe('true');

      unmount();
      renderPage();

      expect(screen.queryByText(WRITE_ONLY_ALERT_TITLE)).toBeNull();
    });
  });
});
