import { test, expect, send } from '../fixtures/security';
import { client, createJob, jobBody, PREFIX, unwrap } from '../fixtures/helpers';

test.describe('SEC-S02 Role enforcement', () => {
  test('TC-SEC-04: jobseeker cannot create a job', async ({ sessions, trackedJobs }) => {
    const { status, body } = await send(sessions.jobseeker.token, (api) =>
      api.post('jobs', { data: jobBody() }),
    );
    // Cleanup guard in case the server wrongly accepts the request.
    const created = unwrap<{ id?: number }>(body, 'job');
    if (created.id) trackedJobs.push(created.id);

    expect(status).toBe(403);
  });

  for (const role of ['jobseeker', 'employerA'] as const) {
    test(`TC-SEC-05: ${role} cannot list users`, async ({ sessions }) => {
      const { status, body } = await send(sessions[role].token, (api) => api.get('users'));
      expect(status).toBe(403);
      expect(JSON.stringify(body)).not.toContain('"users"');
    });
  }
});

test.describe('SEC-S03 Authorization: resource ownership', () => {
  test("TC-SEC-06: employer cannot edit another employer's job", async ({ sessions, trackedJobs }) => {
    // Setup: job owned by employer A
    const apiA = await client(sessions.employerA.token);
    const jobId = await createJob(apiA);
    await apiA.dispose();
    trackedJobs.push(jobId);

    // Attack: employer B tries to edit it
    const attack = await send(sessions.employerB.token, (api) =>
      api.put(`jobs/${jobId}`, { data: { title: `${PREFIX}hijacked` } }),
    );
    expect(attack.status).toBe(403);

    // The job must be unchanged (public endpoint)
    const after = await send(undefined, (api) => api.get(`jobs/${jobId}`));
    expect(unwrap<{ title: string }>(after.body, 'job').title).toBe(jobBody().title);
  });
});