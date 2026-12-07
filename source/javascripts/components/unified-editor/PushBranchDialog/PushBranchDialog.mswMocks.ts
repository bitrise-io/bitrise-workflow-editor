import { delay, http, HttpResponse } from 'msw';

export function pushBranch(error?: string, prUrl?: string) {
  return http.post('/api/app/:appSlug/config/push', async (): Promise<Response> => {
    await delay();

    if (error) {
      return HttpResponse.json({ error_msg: error }, { status: 422 });
    }

    if (prUrl) {
      return HttpResponse.json({ status: 'ok', commit_sha: 'abc123', pr_url: prUrl }, { status: 201 });
    }

    return HttpResponse.json({ status: 'ok', commit_sha: 'abc123' }, { status: 200 });
  });
}

export function pushBranchRefused(code: string, status = 403) {
  return http.post('/api/app/:appSlug/config/push', async (): Promise<Response> => {
    await delay();
    return HttpResponse.json({ code, error_msg: 'Refused by GitHub' }, { status });
  });
}

export function pushBranchMergeConflict() {
  return http.post('/api/app/:appSlug/config/push', async (): Promise<Response> => {
    await delay();
    return HttpResponse.json({ error_msg: 'Merge conflict' }, { status: 409 });
  });
}
