import { Injectable } from '@angular/core';

export const DEFAULT_GIST = 'b7645308da8c5fc98bfba9015008df97';
export const CAMPAIGN_FILE = 'campaign.json';

export interface GistDocument {
  owner: { login: string };
  files: Record<string, { content?: string; truncated?: boolean; raw_url?: string }>;
  updated_at: string;
}

@Injectable({ providedIn: 'root' })
export class GistSyncService {
  private verified: { gistId: string; token: string; owner: string } | null = null;

  lock(): void { this.verified = null; }

  private headers(token = ''): Record<string, string> {
    return { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  private async request<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, { cache: 'no-store', ...init });
    if (!response.ok) {
      if (response.status === 401) throw new Error('GitHub rejected this token. Check its validity and Gist permissions.');
      if (response.status === 404) throw new Error('Gist not found or not accessible. Check the Gist ID.');
      if (response.status === 403 || response.status === 429) throw new Error('GitHub denied access or its API rate limit was reached. Try again later.');
      throw new Error(`GitHub request failed (${response.status}). No local changes were committed.`);
    }
    return response.json() as Promise<T>;
  }

  async read(gistId: string): Promise<{ document: GistDocument; value: unknown }> {
    if (!/^[a-f\d]{20,64}$/i.test(gistId)) throw new Error('Enter a valid hexadecimal Gist ID.');
    const document = await this.request<GistDocument>(`https://api.github.com/gists/${gistId}`, { headers: this.headers() });
    const file = document.files[CAMPAIGN_FILE];
    if (!file) return { document, value: {} };
    let content = file.content;
    if (file.truncated) {
      if (!file.raw_url?.startsWith('https://gist.githubusercontent.com/')) throw new Error('Unexpected raw Gist content URL.');
      const response = await fetch(file.raw_url, { cache: 'no-store' });
      if (!response.ok) throw new Error('Could not fetch the complete campaign file.');
      content = await response.text();
    }
    if (content === undefined) throw new Error('campaign.json has no readable content.');
    try { return { document, value: JSON.parse(content) as unknown }; }
    catch { throw new Error('campaign.json is not valid JSON. Export a backup before repairing the Gist.'); }
  }

  async verify(gistId: string, token: string): Promise<string> {
    this.lock();
    const [user, gist] = await Promise.all([
      this.request<{ login: string }>('https://api.github.com/user', { headers: this.headers(token) }),
      this.request<GistDocument>(`https://api.github.com/gists/${gistId}`, { headers: this.headers(token) })
    ]);
    const owner = gist.owner?.login;
    if (!owner || user.login.toLowerCase() !== owner.toLowerCase() || (gistId === DEFAULT_GIST && owner.toLowerCase() !== 'octarines')) {
      throw new Error('ACCESS DENIED: TOKEN DOES NOT OWN TARGET GIST');
    }
    this.verified = { gistId, token, owner };
    return owner;
  }

  async write(gistId: string, token: string, value: unknown, expectedUpdatedAt: string): Promise<string> {
    const grant = this.verified;
    if (!grant || grant.gistId !== gistId || grant.token !== token) throw new Error('Read-only session. Verify the Gist owner token first.');
    const live = await this.request<GistDocument>(`https://api.github.com/gists/${gistId}`, { headers: this.headers(token) });
    if (live.owner.login.toLowerCase() !== grant.owner.toLowerCase()) { this.lock(); throw new Error('Gist owner changed. Access locked.'); }
    if (live.updated_at !== expectedUpdatedAt) throw new Error('The campaign changed in another session. Refresh before editing to avoid overwriting it.');
    const result = await this.request<GistDocument>(`https://api.github.com/gists/${gistId}`, {
      method: 'PATCH', headers: { ...this.headers(token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: { [CAMPAIGN_FILE]: { content: JSON.stringify(value, null, 2) } } })
    });
    return result.updated_at;
  }
}