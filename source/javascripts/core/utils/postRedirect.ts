import { getCsrfToken } from '@/core/api/client';
import WindowUtils from '@/core/utils/WindowUtils';

/** Navigates the whole page, not just the editor's iframe, with a POST that carries the CSRF token. */
function postRedirect(url: string) {
  const { document } = WindowUtils.instance();

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = url;

  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = 'authenticity_token';
  input.value = getCsrfToken();

  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
}

export default postRedirect;
