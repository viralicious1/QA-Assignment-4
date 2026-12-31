import type { Page } from '@playwright/test';
import { mkdir, mkdtemp, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type BugId = 'B01' | 'B02' | 'B03' | 'B04';
export interface Outcome {
  status: 'REPRODUCED' | 'NOT_REPRODUCED' | 'BLOCKED' | 'ERROR';
  reason: string;
}
type Details = Record<string, unknown>;
interface Observation {
  id: BugId;
  status: Outcome['status'] | 'IN_PROGRESS';
  reason?: string;
  steps: Details[];
  comparison?: Details;
}

export class BlockedInvestigation extends Error {}

export class EvidenceRun {
  readonly observations: Observation[] = [];
  private readonly started = new Date().toISOString();

  private constructor(
    readonly directory: string,
    private readonly environment: Details,
  ) {}

  static async create(root: string, environment: Details) {
    await mkdir(root, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    // mkdtemp also isolates two runs started in the same millisecond.
    const run = new EvidenceRun(await mkdtemp(join(root, timestamp + '-')), environment);
    await run.save('IN_PROGRESS');
    return run;
  }

  // Replace the entire log atomically, so an interruption cannot truncate a previous checkpoint.
  async save(status: 'IN_PROGRESS' | 'COMPLETED' | 'INCOMPLETE' | 'INTERRUPTED') {
    const logPath = join(this.directory, 'observations.json');
    const log = {
      ...this.environment,
      started: this.started,
      status,
      finished: status === 'IN_PROGRESS' ? undefined : new Date().toISOString(),
      observations: this.observations,
    };
    await writeFile(logPath + '.tmp', JSON.stringify(log, null, 2) + '\n');
    await rename(logPath + '.tmp', logPath);
  }

  async begin(id: BugId) {
    const observation: Observation = { id, status: 'IN_PROGRESS', steps: [] };
    await mkdir(join(this.directory, id));
    this.observations.push(observation);
    await this.save('IN_PROGRESS');
    return new BugEvidence(this, observation);
  }
}

export class BugEvidence {
  constructor(
    private readonly run: EvidenceRun,
    readonly observation: Observation,
  ) {}

  async captureEvidence(page: Page, username: string, step: string, details: Details = {}) {
    const { id } = this.observation;
    const file = `${id}/${id}-${step}.png`;
    await page.screenshot({
      path: join(this.run.directory, file),
      animations: 'disabled',
      fullPage: true,
    });
    this.observation.steps.push({ file, username, url: page.url(), ...details });
    await this.run.save('IN_PROGRESS');
  }

  async finish(outcome: Outcome) {
    if (this.observation.steps.length === 0 && outcome.status !== 'ERROR') {
      outcome = { status: 'ERROR', reason: 'No screenshot was recorded. ' + outcome.reason };
    }
    Object.assign(this.observation, outcome);
    await this.run.save('IN_PROGRESS');
  }
}
